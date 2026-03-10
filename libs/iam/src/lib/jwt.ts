import { CryptoKey, CompactSign, compactVerify } from 'jose';
import { v7 as uuidv7 } from 'uuid';

import { REFRESH_TOKEN_EXPIRY_SECONDS, ACCESS_TOKEN_EXPIRY_SECONDS } from './constants';
import { JWTRefreshToken, JWTAccessToken, AccountInfo } from './types';


type IssueRefreshTokenInput = {
  application: string;
  userId: string;
  privateKey: CryptoKey | Uint8Array;
};

export async function issueRefreshToken(input: IssueRefreshTokenInput) {
  const tokenUUID = uuidv7();
  const refreshTokenExpiry = new Date();
  refreshTokenExpiry.setSeconds(refreshTokenExpiry.getSeconds() + REFRESH_TOKEN_EXPIRY_SECONDS);

  const refreshTokenData: JWTRefreshToken = {
    tokenUUID,
    application: input.application,
    userId: input.userId,
  };

  const refreshToken = await new CompactSign(new TextEncoder().encode(JSON.stringify(refreshTokenData)))
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT', exp: refreshTokenExpiry.toUTCString() })
    .sign(input.privateKey);

  return { refreshToken, refreshTokenExpiry };
}


type IssueAccessTokenInput = {
  refreshToken: JWTRefreshToken;
  fullName: string;
  profilePhotoUrl?: string | null;
  account: AccountInfo; // Uses our new AccountInfo
  privateKey: CryptoKey | Uint8Array;
};

export async function issueAccessToken(input: IssueAccessTokenInput) {
  const tokenUUID = uuidv7();
  const accessTokenExpiry = new Date();
  accessTokenExpiry.setSeconds(accessTokenExpiry.getSeconds() + ACCESS_TOKEN_EXPIRY_SECONDS);
  const exp = Math.floor(accessTokenExpiry.getTime() / 1000);

  const accessTokenData: JWTAccessToken = {
    // Standard Claims
    sub: input.refreshToken.userId,
    exp: exp,

    // App Specific
    role: input.account.role,
    projectId: input.account.projectId,
    permissions: input.account.permissions,
    fullName: input.fullName,
    profilePhotoUrl: input.profilePhotoUrl || undefined,

    // Internal Metadata
    tokenUUID,
    parentTokenUUID: input.refreshToken.tokenUUID,
    application: input.refreshToken.application,

    account: input.account,
  };

  const accessToken = await new CompactSign(new TextEncoder().encode(JSON.stringify(accessTokenData)))
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT', exp: accessTokenExpiry.toISOString() })
    .sign(input.privateKey);

  return { accessToken, accessTokenExpiry };
}

type ParseTokenInput = {
  token: string;
  publicKey: CryptoKey | Uint8Array;
};

export async function parseRefreshToken({ token, publicKey }: ParseTokenInput): Promise<JWTRefreshToken> {
  const { payload } = await compactVerify(token, publicKey);
  return JSON.parse(new TextDecoder().decode(payload));
}

export async function parseAccessToken({ token, publicKey }: ParseTokenInput): Promise<JWTAccessToken> {
  const { payload } = await compactVerify(token, publicKey);
  return JSON.parse(new TextDecoder().decode(payload));
}