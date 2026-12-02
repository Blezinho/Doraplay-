import CryptoJS from 'crypto-js';

export const LOCKED_CONFIG = {
  masterPassword: 'Blezinho@2025',
  username: '{Belenzinho}',
  msisdn: '871438092',
  secret: 'mCotB+*f>SYyO@8Em',
} as const;

export interface ParsedTokenPayload {
  user: string;
  timestampMs: number | null;
  msisdn: string;
  secret: string;
  raw: string;
  isValidFormat: boolean;
  isExpired: boolean | null;
}

export function getKeyAndIv(masterPassword: string) {
  const hash = CryptoJS.SHA256(masterPassword);
  const words = hash.words;
  const key = CryptoJS.lib.WordArray.create(words.slice(0, 4), 16);
  const iv = CryptoJS.lib.WordArray.create(words.slice(4, 8), 16);
  return { key, iv };
}

export function aesEncrypt(plaintext: string, masterPassword: string): string {
  const { key, iv } = getKeyAndIv(masterPassword);
  const encrypted = CryptoJS.AES.encrypt(plaintext, key, {
    iv,
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
  });
  return encrypted.ciphertext.toString(CryptoJS.enc.Base64);
}

export function aesDecrypt(cipherBase64: string, masterPassword: string): string {
  const trimmed = cipherBase64.trim();
  if (!trimmed) {
    throw new Error('Informe um token em Base64 para descriptografar.');
  }

  const { key, iv } = getKeyAndIv(masterPassword);
  const cipherParams = CryptoJS.lib.CipherParams.create({
    ciphertext: CryptoJS.enc.Base64.parse(trimmed),
  });

  const decrypted = CryptoJS.AES.decrypt(cipherParams, key, {
    iv,
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
  });

  const utf8 = decrypted.toString(CryptoJS.enc.Utf8);
  if (!utf8) {
    throw new Error('Não foi possível descriptografar com a senha mestre atual.');
  }
  return utf8;
}

export function cleanUser(username: string): string {
  return username.replace(/[{}]/g, '').trim();
}

export function parseTokenPayload(raw: string): ParsedTokenPayload {
  const parts = raw.split('|');
  if (parts.length !== 4) {
    return {
      user: '',
      timestampMs: null,
      msisdn: '',
      secret: '',
      raw,
      isValidFormat: false,
      isExpired: null,
    };
  }

  const [user, tsRaw, msisdn, secret] = parts;
  const parsedTs = Number(tsRaw);
  const isValidTs = Number.isFinite(parsedTs) && parsedTs > 0;

  return {
    user,
    timestampMs: isValidTs ? parsedTs : null,
    msisdn,
    secret,
    raw,
    isValidFormat: true,
    isExpired: isValidTs ? parsedTs < Date.now() : null,
  };
}

export function formatReadableTimestamp(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleString('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function toDatetimeLocalValue(ms: number): string {
  const date = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}
