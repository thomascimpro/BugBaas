import { collection, getDocs, limit, onSnapshot, orderBy, query, QuerySnapshot, where } from "firebase/firestore";
import { db } from "../firebase";

type ParticipantField = "fromUserId" | "toUserId";

// Newest first needs an index from firestore.indexes.json. Without it Firestore can only return an arbitrary selection.
const collectionsWithoutIndex = new Set<string>();

function participantQuery(collectionName: string, field: ParticipantField, uid: string, max: number) {
  const participant = where(field, "==", uid);
  return collectionsWithoutIndex.has(collectionName)
    ? query(collection(db, collectionName), participant, limit(max))
    : query(collection(db, collectionName), participant, orderBy("createdAt", "desc"), limit(max));
}

function indexIsMissing(collectionName: string, error: unknown): boolean {
  if ((error as { code?: string } | null)?.code !== "failed-precondition") return false;
  collectionsWithoutIndex.add(collectionName);
  return true;
}

export async function getRecentDocuments(collectionName: string, field: ParticipantField, uid: string, max: number): Promise<QuerySnapshot> {
  try {
    return await getDocs(participantQuery(collectionName, field, uid, max));
  } catch (error) {
    if (!indexIsMissing(collectionName, error)) throw error;
    return getDocs(participantQuery(collectionName, field, uid, max));
  }
}

export function subscribeRecentDocuments(collectionName: string, field: ParticipantField, uid: string, max: number, onNext: (snapshot: QuerySnapshot) => void): () => void {
  let stopped = false;
  let unsubscribe: () => void = () => undefined;
  const subscribe = (retry: boolean) => {
    unsubscribe = onSnapshot(participantQuery(collectionName, field, uid, max), onNext, (error) => {
      if (indexIsMissing(collectionName, error) && !stopped && retry) subscribe(false);
    });
  };
  subscribe(true);
  return () => {
    stopped = true;
    unsubscribe();
  };
}
