// ------------- Resource group related parameters -------------
param resource_group_id_as_unique_string string = uniqueString(resourceGroup().id)
param location string = resourceGroup().location
param tenant_id string = '6939dd6b-d6a4-4d32-9c99-a4399c783cd8'

// ------------- Network related parameters -------------
param virtual_network_name string = 'tmr-shopify-virtual-network'
param virtual_network_CIDR string = '192.168.7.0/28'

param app_services_subnet_name string = 'default-subnet'
param app_services_subnet_CIDR string = '192.168.7.0/28'

param app_services_nat_gateway_ip_name string = 'app-services-nat-gateway-ip'
param app_service_nat_gateway_name string = 'app-service-nat-gateway'

param vpn_dedicated_static_ip_addresses array
param static_access_policies array

// ------------- KeyVault related parameters -------------
@allowed(['tmrshopifykv', 'tmrshopifykvdev'])
param key_vault_name string

// ------------- App Service Plan related parameters -------------
param app_service_plan_name string = 'tmr-shopify-asp'
@allowed(['B1', 'B2', 'B3', 'P0v3', 'P1v3', 'P1mv3', 'P2v3', 'P2mv3', 'P3v3', 'P3mv3', 'P4mv3', 'P5mv3'])
param app_service_plan_sku string
@allowed(['PremiumV3', 'Basic'])
param app_service_plan_sku_tier string

// ------------- App Service related parameters -------------
@allowed(['tmr-shopify-checkout-app', 'tmr-shopify-checkout-app-dev'])
param app_service_name string

param app_service_startup_script string

// ------------- Database related parameters -------------
@allowed(['tmr-shopify-database', 'tmr-shopify-dev-database'])
param database_resource_name string
@allowed(['Standard_B1ms', 'Standard_B2s'])
param database_sku_name string
param database_sku_tier string = 'Burstable'
param postgresql_version string = '16'
param admin_username string = 'db_admin'
@secure()
param database_admin_password string

// ------------- Create public address for our NAT gateway -------------
resource nat_gateway_public_ip 'Microsoft.Network/publicIPAddresses@2021-05-01' = {
  name: app_services_nat_gateway_ip_name
  location: location
  sku: {
    name: 'Standard'
  }
  properties: {
    publicIPAddressVersion: 'IPv4'
    publicIPAllocationMethod: 'Static'
    idleTimeoutInMinutes: 4
  }
}

// ------------- Create NAT gateway -------------
resource app_services_nat_gateway 'Microsoft.Network/natGateways@2021-05-01' = {
  name: app_service_nat_gateway_name
  location: location
  sku: {
    name: 'Standard'
  }
  properties: {
    idleTimeoutInMinutes: 4
    publicIpAddresses: [
      {
        id: nat_gateway_public_ip.id
      }
    ]
  }
}

// ------------- Create our Virtual Network -------------
resource virtual_network 'Microsoft.Network/virtualNetworks@2022-07-01' = {
  name: virtual_network_name
  location: location
  properties: {
    addressSpace: {
      addressPrefixes: [
        virtual_network_CIDR
      ]
    }
    subnets: [
      {
        name: app_services_subnet_name
        properties: {
          addressPrefix: app_services_subnet_CIDR
          natGateway: {
            id: app_services_nat_gateway.id
          }
          delegations: [
            {
              name: 'app-service-outbound-subnet-delegation'
              properties: {
                serviceName: 'Microsoft.Web/serverfarms'
              }
            }
          ]
        }
      }
    ]
  }
}

// ------------- Create our Database -------------
resource postgresql_server 'Microsoft.DBforPostgreSQL/flexibleServers@2023-12-01-preview' = {
  location: location
  name: database_resource_name
  sku: {
    name: database_sku_name
    tier: database_sku_tier
  }
  properties: {
    storage: {
      storageSizeGB: 32
    }
    createMode: 'Default'
    version: postgresql_version
    administratorLogin: admin_username
    administratorLoginPassword: database_admin_password
    backup: {
      backupRetentionDays: 7
      geoRedundantBackup: 'Disabled'
    }
  }
}

// ------------- Add firewall rules to our Database -------------
resource allow_nat_gateway_firewall_rule 'Microsoft.DBforPostgreSQL/flexibleServers/firewallRules@2023-12-01-preview' = {
  name: 'allow-${nat_gateway_public_ip.name}'
  parent: postgresql_server
  properties: {
    startIpAddress: nat_gateway_public_ip.properties.ipAddress
    endIpAddress: nat_gateway_public_ip.properties.ipAddress
  }
}

resource allow_vpn_firewall_rules 'Microsoft.DBforPostgreSQL/flexibleServers/firewallRules@2023-12-01-preview' = [
  for (ip, index) in vpn_dedicated_static_ip_addresses: {
    name: 'allow-developer-${index}'
    parent: postgresql_server
    properties: {
      endIpAddress: ip
      startIpAddress: ip
    }
  }
]

// ------------- Create an App Service Plan (called Server Farm here) -------------
resource app_service_plan 'Microsoft.Web/serverfarms@2022-03-01' = {
  name: app_service_plan_name
  location: location
  kind: 'linux'
  properties: {
    reserved: true
  }
  sku: {
    name: app_service_plan_sku
    tier: app_service_plan_sku_tier
    size: app_service_plan_sku
    family: app_service_plan_sku
    capacity: 1
  }
}

// ------------- Create App Service -------------
var ip_security_restrictions = [
  for (ip, index) in vpn_dedicated_static_ip_addresses: {
    name: 'allow-developer-${index}'
    ipAddress: '${ip}/32'
    priority: index * 100 + 100
    action: 'Allow'
  }
]

var allow_azure_devops = [
  {
    action: 'Allow'
    priority: 150
    name: 'azure-devops-agents'
    tag: 'ServiceTag'
    ipAddress: 'AzureCloud'
  }
]

resource kinkly_shop_app 'Microsoft.Web/sites@2023-12-01' = {
  name: '${app_service_name}-${resource_group_id_as_unique_string}'
  dependsOn: [
    virtual_network
  ]
  location: location
  kind: 'linux'
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    serverFarmId: app_service_plan.id
    vnetRouteAllEnabled: true
    virtualNetworkSubnetId: resourceId(
      'Microsoft.Network/virtualNetworks/subnets',
      virtual_network_name,
      app_services_subnet_name
    )
    siteConfig: {
      appCommandLine: app_service_startup_script
      ftpsState: 'Disabled'
      linuxFxVersion: 'NODE|20-lts'
      scmIpSecurityRestrictionsDefaultAction: 'Deny'
      scmIpSecurityRestrictions: concat(ip_security_restrictions, allow_azure_devops)
      httpLoggingEnabled: true
      http20Enabled: true
      alwaysOn: true
    }
  }
}

resource kinkly_shop_app_staging 'Microsoft.Web/sites/slots@2023-12-01' = {
  name: 'staging'
  dependsOn: [
    virtual_network
  ]
  location: location
  parent: kinkly_shop_app
  properties: {
    serverFarmId: app_service_plan.id
    vnetRouteAllEnabled: true
    virtualNetworkSubnetId: resourceId(
      'Microsoft.Network/virtualNetworks/subnets',
      virtual_network_name,
      app_services_subnet_name
    )
    siteConfig: {
      autoSwapSlotName: 'production'
      appCommandLine: app_service_startup_script
      ftpsState: 'Disabled'
      linuxFxVersion: 'NODE|20-lts'
      scmIpSecurityRestrictionsDefaultAction: 'Deny'
      scmIpSecurityRestrictions: concat(ip_security_restrictions, allow_azure_devops)
      httpLoggingEnabled: true
      http20Enabled: true
      alwaysOn: true
    }
  }
}

resource kinkly_shop_app_config 'Microsoft.Web/sites/config@2023-12-01' = {
  name: 'logs'
  parent: kinkly_shop_app
  properties: {
    applicationLogs: {
      fileSystem: {
        level: 'Information'
      }
    }
    httpLogs: {
      fileSystem: {
        enabled: true
        retentionInDays: 7
        retentionInMb: 100
      }
    }
  }
}

var app_service_policies = [
  {
    tenantId: tenant_id
    objectId: kinkly_shop_app.identity.principalId
    permissions: {
      secrets: [
        'get'
        'list'
      ]
      certificates: [
        'get'
        'list'
      ]
    }
  }
]

var vpn_rules = [for item in vpn_dedicated_static_ip_addresses: { value: '${item}/32' }]

// ------------- Create a KeyVault -------------
resource key_vault 'Microsoft.KeyVault/vaults@2022-07-01' = {
  name: key_vault_name
  location: location
  properties: {
    sku: {
      family: 'A'
      name: 'standard'
    }
    enabledForTemplateDeployment: true
    tenantId: tenant_id
    accessPolicies: concat(static_access_policies, app_service_policies)
    networkAcls: {
      ipRules: concat(vpn_rules, [
        {
          value: nat_gateway_public_ip.properties.ipAddress
        }
      ])
      bypass: 'AzureServices'
      defaultAction: 'Deny'
    }
  }
}
