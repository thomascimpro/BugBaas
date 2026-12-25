import React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "./AppText";
import { MotionPressable as Pressable } from "./motion";
import { BugReport, ReportType } from "../types";
import { BugArtId } from "../services/bugArt";
import { useI18n } from "../services/i18n";
import { defaultOrganizationId } from "../services/organizationService";
import { BugArtImage } from "./BugArtImage";
import { SeverityBadge } from "./SeverityBadge";
import { StatusBadge } from "./StatusBadge";

const bugArtBySeverity = {
  Laag: ["zilvervisje", "fruitvlieg", "bladluis"],
  Normaal: ["mier", "mot", "pissebed"],
  Hoog: ["sprinkhaan", "lieveheersbeestje", "boktor"],
  Kritiek: ["schorpioen", "neushoornkever", "goliathkever"]
} as const;

const reportTypeMeta: Record<ReportType, { labelKey: string; color: string; background: string; art?: BugArtId }> = {
  bug: { labelKey: "report.badge.bug", color: "#f2a49c", background: "rgba(245,110,95,0.24)" },
  tip: { labelKey: "report.badge.tip", color: "#94fad1", background: "rgba(90,220,160,0.2)", art: "gaasvlieg" },
  workaround: { labelKey: "report.badge.workaround", color: "#bba8e6", background: "rgba(160,130,255,0.24)", art: "pissebed" },
  idea: { labelKey: "report.badge.idea", color: "#ffdc8f", background: "rgba(255,205,80,0.22)", art: "juweelkever" }
};

function bugArtForReport(bug: BugReport) {
  const reportType = bug.reportType ?? "bug";
  if (reportType !== "bug") return reportTypeMeta[reportType].art ?? "zilvervisje";
  const options = bugArtBySeverity[bug.severity];
  const seed = `${bug.id}${bug.title}${bug.project}`.split("").reduce((total, char) => total + char.charCodeAt(0), 0);
  return options[seed % options.length];
}

export function BugCard({ bug, index, onPress }: { bug: BugReport; index: number; onPress: () => void }) {
  const { t } = useI18n();
  const upvotes = bug.upvoteCount ?? 0;
  const reportType = bug.reportType ?? "bug";
  const meta = reportTypeMeta[reportType];
  const isOrganizationReport = Boolean(bug.organizationId && bug.organizationId !== defaultOrganizationId);
  const organizationName = bug.organizationName || bug.organizationId || "";

  return (
    <Pressable enterIndex={index} style={[styles.card, { borderColor: meta.color }]} onPress={onPress}>
      <View style={styles.artPanel}>
        <BugArtImage bugId={bugArtForReport(bug)} size={74} />
      </View>
      <View style={styles.body}>
        <View style={styles.topLine}>
          <Text style={styles.date}>{new Date(bug.createdAt).toLocaleDateString(t("date.locale"))}</Text>
        </View>
        <Text style={styles.title} numberOfLines={2}>{bug.title}</Text>
        <Text style={styles.meta} numberOfLines={1}>{bug.reporterName}</Text>
        <View style={styles.row}>
          <View style={[styles.typeBadge, { backgroundColor: meta.background, borderColor: meta.color }]}>
            <Text style={[styles.typeBadgeText, { color: meta.color }]}>{t(meta.labelKey)}</Text>
          </View>
          {isOrganizationReport && (
            <View style={styles.organizationBadge}>
              <Text style={styles.organizationBadgeText} numberOfLines={1}>{t("bug.organizationBadge", { name: organizationName })}</Text>
            </View>
          )}
          {reportType === "bug" && (
            <>
              <SeverityBadge severity={bug.severity} />
              <StatusBadge status={bug.status} />
            </>
          )}
        </View>
        <View style={styles.footer}>
          <Text style={styles.upvotes}>+{upvotes}</Text>
          <Text style={styles.bonus}>{t("detail.upvotes").toLowerCase()}</Text>
          <View style={styles.detailButton}>
            <Text style={styles.detailButtonText}>{t("common.details")}</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: "stretch",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    minHeight: 154,
    overflow: "hidden",
    padding: 12,
    shadowColor: "#14332a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6
  },
  artPanel: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 18,
    justifyContent: "center",
    minHeight: 130,
    width: 104
  },
  body: {
    flex: 1,
    minWidth: 0
  },
  topLine: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    justifyContent: "space-between"
  },
  project: {
    color: "#94fad1",
    flex: 1,
    fontSize: 12,
    fontWeight: "900"
  },
  title: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "900",
    lineHeight: 21,
    marginTop: 5
  },
  upvotes: {
    color: "#94fad1",
    fontSize: 12,
    fontWeight: "900"
  },
  meta: {
    color: "#cfe6d6",
    fontSize: 12,
    fontWeight: "800",
    marginTop: 4
  },
  bonus: {
    color: "#cfe6d6",
    flex: 1,
    fontSize: 12,
    fontWeight: "800"
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10
  },
  typeBadge: {
    alignItems: "center",
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 30,
    paddingHorizontal: 10
  },
  typeBadgeText: {
    fontSize: 11,
    fontWeight: "900"
  },
  organizationBadge: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,208,80,0.6)",
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: "center",
    maxWidth: "100%",
    minHeight: 30,
    paddingHorizontal: 10
  },
  organizationBadgeText: {
    color: "#ffd95e",
    fontSize: 11,
    fontWeight: "900"
  },
  date: {
    color: "#cfe6d6",
    fontSize: 12,
    fontWeight: "800"
  },
  footer: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    marginTop: 12
  },
  detailButton: {
    alignItems: "center",
    backgroundColor: "#128255",
    borderRadius: 18,
    justifyContent: "center",
    minHeight: 34,
    paddingHorizontal: 12
  },
  detailButtonText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "900"
  }
});
