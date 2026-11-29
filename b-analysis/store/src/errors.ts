export class DictionaryFileError extends Error {
	constructor(
		readonly path: string,
		reason: string,
	) {
		super(`Invalid dictionary file ${path}: ${reason}`);
		this.name = "DictionaryFileError";
	}
}
