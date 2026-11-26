import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const violations = pgTable('violations', {
  id: serial('id').primaryKey(),
  caseCode: text('case_code').notNull().unique(),
  userId: integer('user_id').references(() => users.id),
  wilayaCode: text('wilaya_code').notNull(),
  wilayaName: text('wilaya_name').notNull(),
  commune: text('commune').notNull(),
  agencyName: text('agency_name').notNull().default('مديرية التوزيع المحلية'),
  utilityType: text('utility_type').notNull(), // 'electricity' | 'gas' | 'water'
  violationType: text('violation_type').notNull(), // 'arbitrary_cut' | 'box_tampering' | 'unnotified_disconnection'
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
  lastPaymentAmountDzd: integer('last_payment_amount_dzd').notNull(),
  daysSincePayment: integer('days_since_payment').notNull(),
  receiptNumber: text('receipt_number').notNull(),
  paymentChannel: text('payment_channel').notNull(),
  estimatedLossDzd: integer('estimated_loss_dzd').notNull(),
  spoiledGoodsNote: text('spoiled_goods_note').notNull(),
  meterReference: text('meter_reference').notNull(),
  citizenCategory: text('citizen_category').notNull(), // 'merchant' | 'household' | 'clinic_pharmacy'
  directiveContradiction: boolean('directive_contradiction').notNull().default(true),
  violatedDirectiveCode: text('violated_directive_code').notNull(),
  evidencePhotoUrl: text('evidence_photo_url').notNull(),
  receiptPhotoUrl: text('receipt_photo_url'),
  exifCaptured: boolean('exif_captured').notNull().default(false),
  exifDevice: text('exif_device'),
  // V2 Forensic Integrity Engine
  sha256Hash: text('sha256_hash'),
  ntpLockedAt: timestamp('ntp_locked_at'),
  // V2 AI Vision & Arabic/French OCR Pipeline
  aiClassification: text('ai_classification'), // 'CUT_AT_SATELLITE' | 'EXPOSED_WIRES' | 'METER_REMOVED'
  aiHazardSeverity: text('ai_hazard_severity'), // 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'
  aiConfidence: integer('ai_confidence'),
  aiTechnicalNotes: text('ai_technical_notes'),
  ocrReferenceNumber: text('ocr_reference_number'),
  ocrAmountDzd: integer('ocr_amount_dzd'),
  ocrPaymentDate: text('ocr_payment_date'),
  // V2 Lifecycle & Agency Accountability
  status: text('status').notNull().default('documented'), // legacy label sync
  lifecycleStatus: text('lifecycle_status').notNull().default('DOCUMENTED'), // 'DOCUMENTED' | 'COMPLAINT_SENT' | 'RESOLVED'
  complaintSentAt: timestamp('complaint_sent_at'),
  resolvedAt: timestamp('resolved_at'),
  reportedAt: timestamp('reported_at').defaultNow().notNull(),
});

export const complaints = pgTable('complaints', {
  id: serial('id').primaryKey(),
  violationId: integer('violation_id')
    .references(() => violations.id)
    .notNull(),
  userId: integer('user_id').references(() => users.id),
  complainantName: text('complainant_name').notNull(),
  recipientTarget: text('recipient_target').notNull(),
  letterText: text('letter_text').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  violations: many(violations),
  complaints: many(complaints),
}));

export const violationsRelations = relations(violations, ({ one, many }) => ({
  reporter: one(users, {
    fields: [violations.userId],
    references: [users.id],
  }),
  complaints: many(complaints),
}));

export const complaintsRelations = relations(complaints, ({ one }) => ({
  violation: one(violations, {
    fields: [complaints.violationId],
    references: [violations.id],
  }),
  author: one(users, {
    fields: [complaints.userId],
    references: [users.id],
  }),
}));

export type ViolationRecord = typeof violations.$inferSelect;
export type NewViolationRecord = typeof violations.$inferInsert;
export type ComplaintRecord = typeof complaints.$inferSelect;
