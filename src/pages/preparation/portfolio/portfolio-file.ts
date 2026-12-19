/** 서버(`PortfolioFileValidator`)와 같은 상한 */
export const MAX_PDF_SIZE = 10 * 1024 * 1024;
export const MAX_TITLE_LENGTH = 255;

/** 서버처럼 `.pdf` 확장자로 판정한다. 내용 시그니처(`%PDF-`)는 서버가 확인한다. */
export function isPortfolioPdf(file: File) {
  return /\.pdf$/i.test(file.name);
}

/** 파일명에서 마지막 확장자를 뺀 이름. 제목이 비어 있을 때 채운다. */
export function fileTitle(file: File) {
  return file.name.replace(/\.[^.]+$/, '').slice(0, MAX_TITLE_LENGTH);
}
