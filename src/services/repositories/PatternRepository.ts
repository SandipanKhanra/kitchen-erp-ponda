import { collection, deleteDoc, doc, getDocs, setDoc } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../../config/firebase';
import { MenuPattern } from '../../types/recipe';
import { IPatternRepository } from '../../types/repositories';
import { SafeStorage } from '../../utils/safeStorage';

export class PatternRepository implements IPatternRepository {
  private getLocalKey(centerId: string): string {
    return `kitchen_patterns_${centerId}`;
  }

  async fetchCenterPatterns(centerId: string): Promise<MenuPattern[]> {
    if (!centerId) return [];

    if (isFirebaseConfigured && db) {
      try {
        let snap = await getDocs(collection(db, 'patterns'));
        if (snap.empty) {
          snap = await getDocs(collection(db, 'centers', centerId, 'patterns'));
        }

        if (!snap.empty) {
          const items: MenuPattern[] = [];
          snap.forEach((d) => {
            const data = d.data() as MenuPattern;
            if (!data.centerId || data.centerId === centerId || data.centerId === 'all') {
              items.push(data);
            }
          });
          SafeStorage.setItem(this.getLocalKey(centerId), items);
          return items;
        }
        return [];
      } catch (err) {
        console.warn('[PatternRepository] Failed to read patterns from Firestore:', err);
      }
    }

    return SafeStorage.getItem<MenuPattern[]>(this.getLocalKey(centerId), []);
  }

  async saveCenterPattern(centerId: string, pattern: MenuPattern): Promise<void> {
    if (!centerId) return;
    const pat: MenuPattern = { ...pattern, centerId, updatedAt: new Date().toISOString() };
    const current = await this.fetchCenterPatterns(centerId);
    const idx = current.findIndex((p) => p.id === pattern.id);
    const updated = idx >= 0 ? current.map((p) => (p.id === pattern.id ? pat : p)) : [pat, ...current];
    SafeStorage.setItem(this.getLocalKey(centerId), updated);

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, 'patterns', pattern.id), pat, { merge: true });
      } catch (err) {
        console.warn('[PatternRepository] Failed to save pattern in Firestore:', err);
      }
    }
  }

  async deleteCenterPattern(centerId: string, patternId: string): Promise<void> {
    if (!centerId) return;
    const current = await this.fetchCenterPatterns(centerId);
    const updated = current.filter((p) => p.id !== patternId);
    SafeStorage.setItem(this.getLocalKey(centerId), updated);

    if (isFirebaseConfigured && db) {
      try {
        await deleteDoc(doc(db, 'patterns', patternId));
      } catch (err) {
        console.warn('[PatternRepository] Failed to delete pattern in Firestore:', err);
      }
    }
  }
}
