import { StyleSheet } from "react-native";

export const sharedStyles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 18,
    paddingBottom: 132
  },
  title: {
    color: "#ffffff",
    fontSize: 28,
    fontWeight: "900",
    marginBottom: 8
  },
  subtitle: {
    color: "#cfe6d6",
    fontSize: 15,
    lineHeight: 21,
    marginBottom: 18
  },
  button: {
    alignItems: "center",
    backgroundColor: "#128255",
    borderBottomColor: "#0b5a3a",
    borderBottomWidth: 4,
    borderRadius: 18,
    elevation: 4,
    marginTop: 10,
    padding: 15,
    shadowColor: "#0b2b1f",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 8
  },
  secondaryButton: {
    alignItems: "center",
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    borderBottomWidth: 4,
    marginTop: 10,
    padding: 15
  },
  dangerButton: {
    alignItems: "center",
    backgroundColor: "#d9483a",
    borderBottomColor: "#8f2b20",
    borderBottomWidth: 4,
    borderRadius: 18,
    marginTop: 10,
    padding: 14
  },
  buttonText: {
    color: "#ffffff",
    fontWeight: "800"
  },
  secondaryButtonText: {
    color: "#ffffff",
    fontWeight: "800"
  },
  input: {
    backgroundColor: "rgba(13,48,34,0.92)",
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 18,
    borderWidth: 1,
    color: "#ffffff",
    marginBottom: 10,
    padding: 12
  },
  label: {
    color: "#ffffff",
    fontWeight: "800",
    marginBottom: 6
  },
  error: {
    color: "#f2a49c",
    fontWeight: "700",
    marginTop: 8
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  }
});
