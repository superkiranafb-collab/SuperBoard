/** Shared workflow constants (safe to import from client & server). */

export const LEAD_STATUSES = [
  "New",
  "Contacted",
  "Qualified",
  "Proposal",
  "Negotiation",
  "Won",
  "Lost",
] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const PRODUCTION_STAGES = [
  "Planned",
  "MaterialRequested",
  "MaterialIssued",
  "ProductionStarted",
  "InProgress",
  "QualityInspection",
  "ProductionCompleted",
  "FinishedGoodsReceived",
] as const;
export type ProductionStage = (typeof PRODUCTION_STAGES)[number];

export const STAGE_LABEL: Record<ProductionStage, string> = {
  Planned: "Planned",
  MaterialRequested: "Material Requested",
  MaterialIssued: "Material Issued",
  ProductionStarted: "Production Started",
  InProgress: "In Progress",
  QualityInspection: "Quality Inspection",
  ProductionCompleted: "Production Completed",
  FinishedGoodsReceived: "Finished Goods Received",
};
