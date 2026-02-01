
import type { Timestamp } from 'firebase/firestore';

export interface Item {
  id: string;
  name: string;
  price: number;
  claimedBy: string[];
  paidBy: string; // Ajouté: Qui a payé pour cet article
}

export interface Group {
  id: string;
  name:string;
  organizer: string;
  items: Item[];
  participants: string[];
  createdAt: Timestamp;
}