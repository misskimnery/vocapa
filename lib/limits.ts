/** 배포 서비스(Vercel)의 요청 한도 4.5MB보다 조금 작게 잡는다. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

/** 뒷면의 짝 맞추기에 서로 다른 단어가 6개 필요하다. */
export const MIN_BACK_WORDS = 6;
