// Note: ======>  can decide to move this to the app/ folder

import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";

// One line in the report. color and bold are optional.
export type ReportItem = { text: string; color?: string; bold?: boolean };

type Props = { title: string; items: ReportItem[] };

// Styles work like CSS, but as an object with camelCase names
const styles = StyleSheet.create({
  page: { padding: 40, fontSize: 12, fontFamily: "Helvetica", color: "#333" },
  title: {
    fontSize: 22,
    color: "#111",
    paddingBottom: 10,
    marginBottom: 16,
    borderBottomWidth: 2,
    borderBottomColor: "#ddd",
    borderBottomStyle: "solid",
  },
  paragraph: { lineHeight: 1.6, marginBottom: 8 },
  footer: {
    position: "absolute",
    bottom: 20,
    left: 40,
    right: 40,
    fontSize: 10,
    color: "#888",
    textAlign: "center",
  },
});

export default function ReportPdf({ title, items }: Props) {
  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <Text style={styles.title}>{title}</Text>

        <View>
          {items.map((item, i) => (
            <Text
              key={i}
              style={[
                styles.paragraph,
                item.color ? { color: item.color } : {},
                item.bold ? { fontFamily: "Helvetica-Bold" } : {},
              ]}
            >
              {item.text}
            </Text>
          ))}
        </View>

        {/* page numbers at the bottom of every page */}
        <Text
          style={styles.footer}
          render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
          fixed
        />
      </Page>
    </Document>
  );
}