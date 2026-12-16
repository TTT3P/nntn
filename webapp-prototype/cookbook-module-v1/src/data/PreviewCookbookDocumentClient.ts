import {
  CookbookDocumentHttpError,
  HttpCookbookDocumentClient,
  type CookbookDocumentClient,
  type LoadedCookbookDocument,
} from "./CookbookDocumentClient";

type CookbookFetcher = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

const PREVIEW_DOCUMENT_PATH = "/nntn-cookbook/current-v6.json";

function validatePreviewDocumentUrl(value: string): string {
  if (value !== PREVIEW_DOCUMENT_PATH) {
    throw new CookbookDocumentHttpError(0, "INVALID_PREVIEW_DOCUMENT_URL");
  }
  return value;
}

export class PreviewCookbookDocumentClient implements CookbookDocumentClient {
  private readonly reader: HttpCookbookDocumentClient;

  constructor(url: string, fetcher: CookbookFetcher = fetch) {
    const documentUrl = validatePreviewDocumentUrl(url);
    this.reader = new HttpCookbookDocumentClient((_endpoint, init) => fetcher(documentUrl, init));
  }

  load(): Promise<LoadedCookbookDocument> {
    return this.reader.load();
  }

  async save(...request: Parameters<CookbookDocumentClient["save"]>): Promise<never> {
    void request;
    throw new CookbookDocumentHttpError(405, "READ_ONLY_PREVIEW");
  }
}
