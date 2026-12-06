import jwt, { JsonWebTokenError, SignOptions } from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'irfa_bahir_dar_super_secret_jwt_key_2026_secured';
const JWT_EXPIRES_IN = (process.env.JWT_EXPIRES_IN || '8h') as string;

export interface TokenPayload {
  userId: string;
  username: string;
  role: string;
  fullName: string;
  officeId?: string | null;
  fuelStationId?: string | null;
}

export interface DispenseVerificationTokenPayload {
  purpose: 'fuel-dispense';
  jti: string;
  verificationLogId: string;
  cardId: string;
  farmerId: string;
  authorizationId: string;
  fuelTypeId: string;
  stationId: string;
  operatorId: string;
  validFrom: string;
  validTo: string;
}

export interface DispenseVerificationTokenClaims extends DispenseVerificationTokenPayload {
  iat: number;
  exp: number;
}

export const DISPENSE_VERIFICATION_TOKEN_TTL_SECONDS = 120;

const getDispenseVerificationSecret = (): string => {
  const secret = process.env.DISPENSE_VERIFICATION_SECRET || process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('A configured dispense verification signing secret of at least 32 characters is required.');
  }
  return secret;
};

export const signToken = (payload: TokenPayload): string => {
  const options: SignOptions = {
    expiresIn: JWT_EXPIRES_IN as any,
  };
  return jwt.sign(payload, JWT_SECRET, options);
};

export const verifyToken = (token: string): TokenPayload => {
  return jwt.verify(token, JWT_SECRET) as TokenPayload;
};

export const signDispenseVerificationToken = (
  payload: DispenseVerificationTokenPayload,
  issuedAt = Math.floor(Date.now() / 1000)
): string =>
  jwt.sign(
    { ...payload, iat: issuedAt },
    getDispenseVerificationSecret(),
    {
      audience: 'irfa-fuel-dispense',
      expiresIn: DISPENSE_VERIFICATION_TOKEN_TTL_SECONDS,
      issuer: 'irfa',
    }
  );

export const verifyDispenseVerificationToken = (
  token: string
): DispenseVerificationTokenClaims => {
  const decoded = jwt.verify(token, getDispenseVerificationSecret(), {
    audience: 'irfa-fuel-dispense',
    ignoreExpiration: true,
    issuer: 'irfa',
  });

  if (typeof decoded === 'string') {
    throw new JsonWebTokenError('Invalid dispense verification token payload.');
  }

  const stringClaims: Array<keyof DispenseVerificationTokenPayload> = [
    'jti',
    'verificationLogId',
    'cardId',
    'farmerId',
    'authorizationId',
    'fuelTypeId',
    'stationId',
    'operatorId',
    'validFrom',
    'validTo',
  ];
  if (
    decoded.purpose !== 'fuel-dispense' ||
    stringClaims.some((claim) => typeof decoded[claim] !== 'string' || !decoded[claim]) ||
    !Number.isInteger(decoded.iat) ||
    !Number.isInteger(decoded.exp) ||
    (decoded.exp as number) <= (decoded.iat as number) ||
    (decoded.exp as number) - (decoded.iat as number) > DISPENSE_VERIFICATION_TOKEN_TTL_SECONDS
  ) {
    throw new JsonWebTokenError('Invalid dispense verification token claims.');
  }

  return decoded as DispenseVerificationTokenClaims;
};
