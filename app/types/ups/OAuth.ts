export interface GenerateTokenResponse {
  refresh_token_expires_in: string;
  refresh_token_status:     string;
  token_type:               string;
  issued_at:                string;
  client_id:                string;
  access_token:             string;
  refresh_token:            string;
  scope:                    string;
  refresh_token_issued_at:  string;
  expires_in:               string;
  refresh_count:            string;
  status:                   string;
}

export interface GenerateClientTokenResponse {
  token_type:               string;
  issued_at:                string;
  client_id:                string;
  access_token:             string;
  scope:                    string;
  expires_in:               string;
  refresh_count:            string;
  status:                   string;
}