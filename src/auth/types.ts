export interface JWTToken {
  token: string;
  expiresAt: number;
}

export interface OnboardingResponse {
  jwt_token: string;
  expires_at?: number;
}

export interface ParadexCredentials {
  account: string;
  privateKey: string;
}
