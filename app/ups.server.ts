import prisma from "./db.server";
import { StatusCodes } from 'http-status-codes';
import { Session } from "@shopify/shopify-app-remix/server";
import { GenerateClientTokenResponse, GenerateTokenResponse } from "./types/ups/OAuth";
import { RateReqeustVersion, RatingRequest, RateRequestOption, RateResponse, RatingResponse } from "./types/ups/Rating";
import { TimeInTransitReqeustVersion, TimeInTransitRequest, TimeInTransitResponse } from "./types/ups/TimeInTransit";

const ups = {
  config: {
    clientId: process.env.UPS_CLIENT_ID || "",
    clientSecret: process.env.UPS_CLIENT_SECRET || "",
    baseUrl: process.env.NODE_ENV != "production" ? "https://wwwcie.ups.com" : "https://onlinetools.ups.com",
    callbackUrl: (session: Session) => {
      const appName = `${process.env.NODE_ENV != "production" ? "dev-" : ""}tmr-app`;

      const shopHandle = session.shop.split(".").at(0);
      const redirectUri = `https://admin.shopify.com/store/${shopHandle}/apps/${appName}/app/setup/ups/callback`;
      return redirectUri;
    },
  },
  utils: {
    parsers: {
      /**
       * @param location
       * @description
       * This function is used to parse the location header from the UPS API response
       * and extract the required parameters for the UPS API authentication
       * based on the documentation here: The UPS login redirection URI in the following format: https://developer.ups.com/api/reference?loc=en_US#operation/AuthorizeClient!c=302&path=location&t=response
      */
      authoriseLocation: (location: string) => {
        const url = new URL(location);
        const searchParams = url.searchParams;
        const state = searchParams.get("state");
        const scope = searchParams.get("scope");
        const type = searchParams.get("type");
        const responseType = searchParams.get("response_type");
        const redirectUri = searchParams.get("redirect_uri");
        const clientId = searchParams.get("client_id");

        return {
          type,
          state,
          scope,
          responseType,
          redirectUri,
          clientId
        }
      }
    },
    sessionReference: (session: Session) => {
      return prisma.session.findUnique({
        where: { id: session.id },
        include: {
          upsAccessToken: true,
          upsClientAccessToken: true
        }
      });
    },
    authorizeClient: async (session: Session) => {
      // TODO implement the code challenge for security
      const redirectUri = ups.config.callbackUrl(session);
      const response = await fetch(`${ups.config.baseUrl}/security/v1/oauth/authorize?client_id=${ups.config.clientId}&redirect_uri=${redirectUri}&response_type=code`, {
        method: "GET",
        redirect: "manual"
      });

      if (response.status == StatusCodes.MOVED_TEMPORARILY) {
        const location = response.headers.get("Location");
        const appName = response.headers.get("appname");
        const displayNmae = response.headers.get("displayname");
        if (!location) return {
          location: null,
          appName,
          displayNmae
        }

        return {
          location: {
            raw: location,
            parsed: ups.utils.parsers.authoriseLocation(location)
          },
          appName,
          displayNmae
        }
      } else {
        const responseJson = await response.json();
        console.error("Error while trying to authorize the client", JSON.stringify(responseJson, null, 2));
        return {
          location: null,
          appName: null,
          displayNmae: null
        }
      }
    },
    accessToken: {
      refresh: async (session: Session) => {
        const sessionStorage = await ups.utils.sessionReference(session);
        if (!sessionStorage || !sessionStorage.upsAccessToken) return {
          session: null
        }

        const now = new Date();
        const expiresAt = new Date(sessionStorage.upsAccessToken.issuedAt);
        expiresAt.setSeconds(expiresAt.getSeconds() + sessionStorage.upsAccessToken.expiresIn);
        if (now < expiresAt) return { session: sessionStorage }

        // TODO check if the refresh tokan is still active.
        const refreshTokenExpiresAt = new Date(sessionStorage.upsAccessToken.refreshTokenIssuedAt);
        refreshTokenExpiresAt.setSeconds(refreshTokenExpiresAt.getSeconds() + sessionStorage.upsAccessToken.refreshTokenExpiresIn);
        if (now > refreshTokenExpiresAt) {
          console.error("Refresh token has expired");
          return { session: null }
        }

        console.log("Access token has expired, refreshing the token");
        const formData = {
          grant_type: 'refresh_token',
          refresh_token: sessionStorage.upsAccessToken.refreshToken
        };

        const response = await fetch(`${ups.config.baseUrl}/security/v1/oauth/refresh`, {
          method: "POST",
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Authorization': 'Basic ' + Buffer.from(`${ups.config.clientId}:${ups.config.clientSecret}`).toString('base64')
          },
          body: new URLSearchParams(formData).toString()
        });

        if (response.status == StatusCodes.OK) {
          const data = await response.json() as GenerateTokenResponse;
          const updatedSession = await prisma.session.update({
            where: { id: session.id },
            data: {
              upsAccessToken: {
                update: {
                  clientId: ups.config.clientId,
                  refreshTokenExpiresIn: Number(data.refresh_token_expires_in),
                  refreshTokenStatus: data.refresh_token_status,
                  tokenType: data.token_type,
                  accessToken: data.access_token,
                  refreshToken: data.refresh_token,
                  expiresIn: Number(data.expires_in),
                  issuedAt: new Date(Number(data.issued_at)),
                  refreshTokenIssuedAt: new Date(Number(data.refresh_token_issued_at)),
                  refreshCount: isNaN(Number(data.refresh_count)) ? 0 : Number(data.refresh_count),
                  status: data.status,
                  scope: data.scope ?? ''
                }
              }
            },
            select: { upsAccessToken: true }
          });

          return {
            session: updatedSession,
          }
        } else {
          console.error("Error while trying to refresh the access token", response);
          return { session: null }
        }
      },
      create: async (session: Session, code: string) => {
        const formData = {
          grant_type: 'authorization_code',
          code,
          redirect_uri: ups.config.callbackUrl(session)
        };

        const response = await fetch(`${ups.config.baseUrl}/security/v1/oauth/token`, {
          method: "POST",
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Authorization': 'Basic ' + Buffer.from(`${ups.config.clientId}:${ups.config.clientSecret}`).toString('base64')
          },
          body: new URLSearchParams(formData).toString()
        });

        if (response.status == StatusCodes.OK) {
          const data = await response.json() as GenerateTokenResponse;
          const updatedSession = await prisma.session.update({
            where: { id: session.id },
            data: {
              upsAccessToken: {
                create: {
                  code,
                  appName: "TMR App",
                  clientId: ups.config.clientId,
                  refreshTokenExpiresIn: Number(data.refresh_token_expires_in),
                  refreshTokenStatus: data.refresh_token_status,
                  tokenType: data.token_type,
                  accessToken: data.access_token,
                  refreshToken: data.refresh_token,
                  expiresIn: Number(data.expires_in),
                  issuedAt: new Date(Number(data.issued_at)),
                  refreshTokenIssuedAt: new Date(Number(data.refresh_token_issued_at)),
                  refreshCount: isNaN(Number(data.refresh_count)) ? 0 : Number(data.refresh_count),
                  status: data.status,
                  scope: data.scope ?? ''
                }
              }
            },
            select: { upsAccessToken: true }
          });

          return {
            session: updatedSession,
          }
        } else {
          const responseJson = await response.json();
          console.error("UPS Client - Access Token Create:", JSON.stringify({ response: responseJson, request: formData }, null, 2));
          return {
            session: null
          }
        }
      },
      client: async (session: Session) => {
        const formData = {
          grant_type: 'client_credentials',
        };

        const response = await fetch(`${ups.config.baseUrl}/security/v1/oauth/token`, {
          method: "POST",
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Authorization': 'Basic ' + Buffer.from(`${ups.config.clientId}:${ups.config.clientSecret}`).toString('base64')
          },
          body: new URLSearchParams(formData).toString()
        });

        if (response.status == StatusCodes.OK) {
          const data = await response.json() as GenerateClientTokenResponse;
          const updatedSession = await prisma.session.update({
            where: { id: session.id },
            select: { upsClientAccessToken: true },
            data: {
              upsClientAccessToken: {
                upsert: {
                  create: {
                    appName: "TMR App",
                    clientId: ups.config.clientId,
                    tokenType: data.token_type,
                    accessToken: data.access_token,
                    expiresIn: Number(data.expires_in),
                    issuedAt: new Date(Number(data.issued_at)),
                    refreshCount: isNaN(Number(data.refresh_count)) ? 0 : Number(data.refresh_count),
                    status: data.status,
                    scope: data.scope ?? ''
                  },
                  update: {
                    accessToken: data.access_token,
                    expiresIn: Number(data.expires_in),
                    issuedAt: new Date(Number(data.issued_at)),
                    refreshCount: isNaN(Number(data.refresh_count)) ? 0 : Number(data.refresh_count),
                    status: data.status,
                    scope: data.scope ?? ''
                  }
                }
              }
            },
          });

          return {
            session: updatedSession,
          }
        } else {
          const responseJson = await response.json();
          console.error("UPS Client - Client Access Token Create:", JSON.stringify({ response: responseJson, request: formData }, null, 2));
          return {
            session: null
          }
        }
      }
    }
  },
  authenticate: {
    admin: async (session: Session) => {
      const sessionStorage = await ups.utils.sessionReference(session);
      if (sessionStorage && sessionStorage.upsAccessToken) return {
        authenticated: true,
        url: null,
        upsAccessToken: sessionStorage.upsAccessToken
      };

      const response = await ups.utils.authorizeClient(session);
      if (response.location) return {
        authenticated: false,
        url: response.location.raw,
        appName: response.appName,
        displayNmae: response.displayNmae
      };

      return {
        authenticated: false,
        url: null,
        appName: response.appName,
        displayNmae: response.displayNmae
      };
    },
    client: async (session: Session, code?: string) => {
      if (code) return ups.utils.accessToken.create(session, code);
      return ups.utils.accessToken.refresh(session);
    },
    owner: async (session: Session) => {
      const sessionStorage = await ups.utils.sessionReference(session);
      if (!sessionStorage) return {
        authenticated: false,
      };

      if (!sessionStorage.upsClientAccessToken) {
        const response = await ups.utils.accessToken.client(session);
        if (response.session) return {
          authenticated: true,
          upsAccessToken: response.session.upsClientAccessToken
        }

        return {
          authenticated: false
        }
      }

      const now = new Date();
      const expiresAt = new Date(sessionStorage.upsClientAccessToken.issuedAt);
      expiresAt.setSeconds(expiresAt.getSeconds() + sessionStorage.upsClientAccessToken.expiresIn);
      if (now > expiresAt) {
        console.log("Client Access token has expired, refreshing the token");
        const response = await ups.utils.accessToken.client(session);
        if (response.session) return {
          authenticated: true,
          upsAccessToken: response.session.upsClientAccessToken
        }

        return {
          authenticated: false
        }
      }

      return {
        authenticated: true,
        upsAccessToken: sessionStorage.upsClientAccessToken
      }
    }
  },
  api: (accessToken: string) => {
    return {
      getRates: async (getRatesReqeustData: RatingRequest, requestParams: { version: RateReqeustVersion, option: RateRequestOption }) => {
        const response = await fetch(`${ups.config.baseUrl}/api/rating/${requestParams.version}/${requestParams.option}`, {
          method: "POST",
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken}`
          },
          body: JSON.stringify({
            RateRequest: getRatesReqeustData
          })
        });

        // console.log("UPS Get Rates:", JSON.stringify({response: response, request: getRatesReqeustData, headers: { 'Authorization': `Bearer ${accessToken}` } }, null, 2));
        if (response.status == StatusCodes.OK) {
          const { RateResponse }: RatingResponse = await response.json();
          return { RateResponse }
        } else {
          const responseJson = await response.json();
          console.error("UPS Client - Get Rates:", JSON.stringify({ response: responseJson, request: getRatesReqeustData, headers: { 'Authorization': `Bearer ${accessToken}` } }, null, 2));
          return { error: responseJson }
        }
      },
      getTimeInTransit: async (getTimeInTransitReqeustData: TimeInTransitRequest, requestParams: { version: TimeInTransitReqeustVersion }) => {
        const response = await fetch(`${ups.config.baseUrl}//api/shipments/${requestParams.version}/transittimes`, {
          method: "POST",
          headers: {
            'Content-Type': 'application/json',
            'transId': Math.random().toString(36).substring(2),
            'transactionSrc': 'DEV - TMR App',
            'Authorization': `Bearer ${accessToken}`
          },
          body: JSON.stringify(getTimeInTransitReqeustData)
        });

        if (response.status == StatusCodes.OK) {
          const responseJson: TimeInTransitResponse = await response.json();
          return { TimeInTransitResponse: responseJson }
        } else {
          const responseJson = await response.json();
          console.error("UPS Client - Get Time In Transit:", JSON.stringify({ response: responseJson, request: getTimeInTransitReqeustData, headers: { 'Authorization': `Bearer ${accessToken}` } }, null, 2));
          return { error: responseJson }
        }
      }
    }
  }
}

export default ups;
