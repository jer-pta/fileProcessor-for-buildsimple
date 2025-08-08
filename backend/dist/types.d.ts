import { EntityGroup } from "./sharedTypesypes";
export interface PipelineExecutionStatus {
    executionId: string;
    businessKey: string;
    profileName: string;
    pipelineName: string;
    pipelineVersion: number;
    status: "REQUESTED" | "PROCESSING" | "SPLITTING" | "VERIFICATION" | "PROCESSING_DOCUMENTS" | "FINISHED" | "MARKED_FOR_DELETION" | "TERMINATED";
    inputChannel: string;
    processingResults: string[];
    fileName: string;
    fileContentType: string;
    fileSize: number;
    fileUploadedAt: Date;
    fileUploadedBy: string;
    confidence: number;
    numPages: number;
    numDocuments: number;
    deletionDate: Date;
    splitAt: Date;
    verifiedAt: Date;
    verifiedBy: string;
    documents: DocumentStatus[];
}
export interface DocumentStatus {
    documentId: string;
    status: string;
    processingResult: string;
    numPages: number;
    pages: PageStatus[];
    markedForDeletionAt?: Date;
    markedForDeletionBy?: string;
}
export interface PageStatus {
    pageNumber: number;
    confidence: number;
}
export interface PipelineExecutionResult {
    executionId: string;
    documentId: string;
    pipelineName: string;
    businessKey: string;
    status: string;
    processingResult: "SUCCEEDED" | "DISCARDED" | "FAILED" | "EXPIRED";
    numPages: number;
    pages: Page[];
    fileName: string;
    fileContentType: string;
    documentName: string;
    extractedAt: Date;
    extraction: Extraction;
}
export interface Extraction {
    modelName: string;
    modelVersion: string;
    entityGroups: Record<string, EntityGroup>;
    entityGroupTables: EntityGroupTables;
}
export interface EntityGroupTables {
    positionen: Positionen;
}
export interface Positionen {
    rows: Row[];
}
export interface Row {
    entities: RowEntities;
}
export interface RowEntities {
    positionen_beschreibung: RechnungsdatenRechnungsdatum;
    positionen_gesamtpreisNetto: PositionenGesamtpreisNetto;
}
export interface RechnungsdatenRechnungsdatum {
    value: string;
    rawValue: string;
    confidence: number;
    valid: boolean;
    location: Location;
    alternatives?: RechnungsdatenRechnungsdatum[];
}
export interface Location {
    page: number;
    left: number;
    right: number;
    upper: number;
    lower: number;
}
export interface PositionenGesamtpreisNetto {
    value: number;
    rawValue: string;
    confidence: number;
    valid: boolean;
    location: Location;
}
export interface Page {
    pageNumber: number;
}
//# sourceMappingURL=types.d.ts.map