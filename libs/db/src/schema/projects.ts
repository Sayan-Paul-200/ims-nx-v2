import { sql, relations } from "drizzle-orm";
import { pgTable, uuid, varchar, timestamp, primaryKey } from "drizzle-orm/pg-core";
import { states } from "./locations";
import { billCategories, milestones, gstPercentages } from "./invoices";

// --- Lookups ---
export const projectModes = pgTable("mode_of_project", {
  id: uuid("id")
    .primaryKey()
    .default(sql`uuidv7()`),
  name: varchar("name").notNull(),

  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

// --- Main Entity ---
export const projects = pgTable("project", {
  id: uuid("id")
    .primaryKey()
    .default(sql`uuidv7()`),
  name: varchar("name").notNull(),

  modeOfProjectId: uuid("mode_of_project")
    .references(() => projectModes.id),

  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

// --- Join Table ---
export const projectStates = pgTable("project_state", {
  projectId: uuid("project")
    .references(() => projects.id),
  stateId: uuid("state")
    .references(() => states.id),

  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
}, (t) => ({
  pk: primaryKey({ columns: [t.projectId, t.stateId] }),
}));

export const projectBillCategories = pgTable("project_bill_category", {
  projectId: uuid("project")
    .references(() => projects.id),
  billCategoryId: uuid("bill_category")
    .references(() => billCategories.id),

  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
}, (t) => ({
  pk: primaryKey({ columns: [t.projectId, t.billCategoryId] }),
}));

export const projectMilestones = pgTable("project_milestone", {
  projectId: uuid("project")
    .references(() => projects.id),
  milestoneId: uuid("milestone")
    .references(() => milestones.id),

  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
}, (t) => ({
  pk: primaryKey({ columns: [t.projectId, t.milestoneId] }),
}));

export const projectGstPercentages = pgTable("project_gst_percentage", {
  projectId: uuid("project")
    .references(() => projects.id),
  gstPercentageId: uuid("gst_percentage")
    .references(() => gstPercentages.id),

  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
}, (t) => ({
  pk: primaryKey({ columns: [t.projectId, t.gstPercentageId] }),
}));

// --- Relations ---
export const projectsRelations = relations(projects, ({ one, many }) => ({
  mode: one(projectModes, {
    fields: [projects.modeOfProjectId],
    references: [projectModes.id],
  }),
  states: many(projectStates),
  billCategories: many(projectBillCategories),
  milestones: many(projectMilestones),
  gstPercentages: many(projectGstPercentages),
}));

export const projectStatesRelations = relations(projectStates, ({ one }) => ({
  project: one(projects, {
    fields: [projectStates.projectId],
    references: [projects.id],
  }),
  state: one(states, {
    fields: [projectStates.stateId],
    references: [states.id],
  }),
}));

export const projectBillCategoriesRelations = relations(projectBillCategories, ({ one }) => ({
  project: one(projects, {
    fields: [projectBillCategories.projectId],
    references: [projects.id],
  }),
  billCategory: one(billCategories, {
    fields: [projectBillCategories.billCategoryId],
    references: [billCategories.id],
  }),
}));

export const projectMilestonesRelations = relations(projectMilestones, ({ one }) => ({
  project: one(projects, {
    fields: [projectMilestones.projectId],
    references: [projects.id],
  }),
  milestone: one(milestones, {
    fields: [projectMilestones.milestoneId],
    references: [milestones.id],
  }),
}));

export const projectGstPercentagesRelations = relations(projectGstPercentages, ({ one }) => ({
  project: one(projects, {
    fields: [projectGstPercentages.projectId],
    references: [projects.id],
  }),
  gstPercentage: one(gstPercentages, {
    fields: [projectGstPercentages.gstPercentageId],
    references: [gstPercentages.id],
  }),
}));
