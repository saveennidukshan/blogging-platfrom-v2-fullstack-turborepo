export class ApplicatioError extends Error {
    public readonly code: string;
    public readonly statusCode: number;
    public readonly details? : unknown;

    constructor(params: {
        code: string;
        message: string;
        statusCode: number;
        details?: unknown;
    }){
        super(params.message);
        this.name = new.target.name;
        this.code = params.code;
        this.statusCode = params.statusCode;
        if (params.details !== undefined) this.details = params.details;
        Object.setPrototypeOf(this, new.target.prototype);
    }
}