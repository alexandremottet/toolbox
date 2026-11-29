export class FmpError extends Error {
	constructor(
		message: string,
		readonly endpoint: string,
	) {
		super(message);
		this.name = new.target.name;
	}
}

export class FmpPlanError extends FmpError {
	constructor(
		endpoint: string,
		readonly symbol?: string,
		readonly detail?: string,
	) {
		super(
			`FMP plan does not include ${endpoint}${symbol ? ` for ${symbol}` : ""}${detail ? `: ${detail}` : ""}`,
			endpoint,
		);
	}
}

export class FmpBudgetError extends FmpError {
	constructor(
		endpoint: string,
		readonly calls: number,
		readonly limit: number,
	) {
		super(
			`FMP daily call budget reached (${calls}/${limit}), refused ${endpoint}`,
			endpoint,
		);
	}
}

export class FmpCacheMissError extends FmpError {
	constructor(
		endpoint: string,
		readonly key: string,
	) {
		super(`offline: no cached FMP data for ${endpoint} (${key})`, endpoint);
	}
}

export class FmpAuthError extends FmpError {
	constructor(
		endpoint: string,
		readonly status?: number,
	) {
		super(
			status
				? `FMP refused ${endpoint} (HTTP ${status}): check FMP_API_KEY and the plan`
				: `FMP_API_KEY is not set, cannot fetch ${endpoint}`,
			endpoint,
		);
	}
}

export class FmpSchemaError extends FmpError {
	constructor(
		endpoint: string,
		readonly issue: string,
		readonly row?: unknown,
		readonly index?: number,
	) {
		super(
			`FMP ${endpoint}: unexpected response${index === undefined ? "" : ` at row ${index}`}: ${issue}${
				row === undefined ? "" : ` ${JSON.stringify(row).slice(0, 300)}`
			}`,
			endpoint,
		);
	}
}

export class FmpHttpError extends FmpError {
	constructor(
		endpoint: string,
		readonly status: number,
		body: string,
	) {
		super(
			`FMP ${endpoint} failed with HTTP ${status}: ${body.slice(0, 200)}`,
			endpoint,
		);
	}
}
