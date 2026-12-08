import { collection, deleteDoc, doc, getDocs, setDoc } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../../config/firebase';
import { Program } from '../../types/program';
import { IProgramRepository } from '../../types/repositories';
import { SafeStorage } from '../../utils/safeStorage';

export class ProgramRepository implements IProgramRepository {
  private getLocalKey(centerId: string): string {
    return `kitchen_programs_${centerId}`;
  }

  async fetchCenterPrograms(centerId: string): Promise<Program[]> {
    if (!centerId) return [];

    if (isFirebaseConfigured && db) {
      try {
        const snap = await getDocs(collection(db, 'programs'));
        const items: Program[] = [];
        snap.forEach((d) => {
          const data = d.data() as Program;
          if (!data.centerId || data.centerId === centerId) {
            items.push({ ...data, id: data.id || d.id });
          }
        });
        SafeStorage.setItem(this.getLocalKey(centerId), items);
        return items;
      } catch (err) {
        console.warn('[ProgramRepository] Failed to read programs from Firestore:', err);
      }
    }

    return SafeStorage.getItem<Program[]>(this.getLocalKey(centerId), []);
  }

  async saveCenterProgram(centerId: string, program: Program): Promise<void> {
    if (!centerId) return;
    const prog: Program = {
      ...program,
      centerId,
      mealSlot: program.mealSlot || 'dinner',
      updatedAt: new Date().toISOString(),
    };
    const cached = SafeStorage.getItem<Program[]>(this.getLocalKey(centerId), []);
    const idx = cached.findIndex((p) => p.id === prog.id);
    const updated = idx >= 0 ? cached.map((p) => (p.id === prog.id ? prog : p)) : [prog, ...cached];
    SafeStorage.setItem(this.getLocalKey(centerId), updated);

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, 'programs', prog.id), prog, { merge: true });
      } catch (err) {
        console.warn('[ProgramRepository] Failed to save program in Firestore:', err);
      }
    }
  }

  async deleteCenterProgram(centerId: string, programId: string): Promise<void> {
    if (!centerId) return;
    const cached = SafeStorage.getItem<Program[]>(this.getLocalKey(centerId), []);
    SafeStorage.setItem(this.getLocalKey(centerId), cached.filter((p) => p.id !== programId));

    if (isFirebaseConfigured && db) {
      try {
        await deleteDoc(doc(db, 'programs', programId));
      } catch (err) {
        console.warn('[ProgramRepository] Failed to delete program in Firestore:', err);
      }
    }
  }
}
