// Almacén de propuestas y operaciones. Por ahora en memoria del servidor, igual que el BeloMock
// y el panel; la interfaz permite pasarlo a Supabase sin tocar el orquestador.
import type { Operation, Proposal } from '@/contratos';
import type { Bill } from '@/lib/engine/bills';
import type { Envelope } from '@/lib/engine/goals';

export interface OrchestratorStore {
  // Devuelve false si ya existe una propuesta con la misma idemKey (no la guarda)
  insertProposal(p: Proposal): boolean;
  updateProposal(p: Proposal): void;
  getProposal(id: string): Proposal | undefined;
  listProposals(userId: string): Proposal[]; // más reciente primero
  hasIdemKey(idemKey: string): boolean;
  insertOperation(op: Operation): void;
  updateOperation(op: Operation): void;
  getOperationByRef(beloRef: string): Operation | undefined;
  getOperationByProposal(proposalId: string): Operation | undefined;
  listOperations(): Operation[];
  getEnvelopes(userId: string): Envelope[] | undefined; // undefined = todavía sin cargar
  setEnvelopes(userId: string, envelopes: Envelope[]): void;
  // H-22: marca que ya se avisó; devuelve false si ya estaba marcada (un solo aviso por propuesta)
  markReminded(proposalId: string): boolean;
  // D15: recordatorios que Francisco creó desde el chat
  getBills(userId: string): Bill[];
  setBills(userId: string, bills: Bill[]): void;
  nextId(prefix: string): string;
  reset(): void;
}

// Forma JSON del store para el estado compartido de la demo (issue #10, lib/db/demo-state).
// Map y Set no sobreviven a JSON: van como arreglos, en el mismo orden de inserción.
export type StoreDump = {
  proposals: Proposal[];
  idemKeys: string[];
  operations: Operation[];
  envelopes: [string, Envelope[]][];
  reminded: string[];
  bills?: [string, Bill[]][]; // opcional: estados guardados antes de D15 no lo traen
  seq: number;
};

export class MemoryStore implements OrchestratorStore {
  private proposals = new Map<string, Proposal>();
  private idemKeys = new Set<string>();
  private operations = new Map<string, Operation>(); // por beloRef
  private envelopes = new Map<string, Envelope[]>(); // por usuario
  private reminded = new Set<string>(); // propuestas ya avisadas (H-22)
  private bills = new Map<string, Bill[]>(); // recordatorios creados desde el chat (D15)
  private seq = 0;

  insertProposal(p: Proposal): boolean {
    if (this.idemKeys.has(p.idemKey)) return false;
    this.idemKeys.add(p.idemKey);
    this.proposals.set(p.id, structuredClone(p));
    return true;
  }

  updateProposal(p: Proposal): void {
    this.proposals.set(p.id, structuredClone(p));
  }

  getProposal(id: string): Proposal | undefined {
    const p = this.proposals.get(id);
    return p && structuredClone(p);
  }

  listProposals(userId: string): Proposal[] {
    return [...this.proposals.values()]
      .filter((p) => p.userId === userId)
      .reverse()
      .map((p) => structuredClone(p));
  }

  hasIdemKey(idemKey: string): boolean {
    return this.idemKeys.has(idemKey);
  }

  insertOperation(op: Operation): void {
    this.operations.set(op.beloRef, structuredClone(op));
  }

  updateOperation(op: Operation): void {
    this.operations.set(op.beloRef, structuredClone(op));
  }

  getOperationByRef(beloRef: string): Operation | undefined {
    const op = this.operations.get(beloRef);
    return op && structuredClone(op);
  }

  getOperationByProposal(proposalId: string): Operation | undefined {
    for (const op of this.operations.values()) {
      if (op.proposalId === proposalId) return structuredClone(op);
    }
    return undefined;
  }

  listOperations(): Operation[] {
    return [...this.operations.values()].map((op) => structuredClone(op));
  }

  getEnvelopes(userId: string): Envelope[] | undefined {
    const list = this.envelopes.get(userId);
    return list && structuredClone(list);
  }

  setEnvelopes(userId: string, envelopes: Envelope[]): void {
    this.envelopes.set(userId, structuredClone(envelopes));
  }

  markReminded(proposalId: string): boolean {
    if (this.reminded.has(proposalId)) return false;
    this.reminded.add(proposalId);
    return true;
  }

  getBills(userId: string): Bill[] {
    return structuredClone(this.bills.get(userId) ?? []);
  }

  setBills(userId: string, bills: Bill[]): void {
    this.bills.set(userId, structuredClone(bills));
  }

  nextId(prefix: string): string {
    this.seq += 1;
    return `${prefix}-${String(this.seq).padStart(3, '0')}`;
  }

  dump(): StoreDump {
    return structuredClone({
      proposals: [...this.proposals.values()],
      idemKeys: [...this.idemKeys],
      operations: [...this.operations.values()],
      envelopes: [...this.envelopes.entries()],
      reminded: [...this.reminded],
      bills: [...this.bills.entries()],
      seq: this.seq,
    });
  }

  // undefined = arranque en frío o reinicio: queda vacío y los sobres se recargan del seed
  load(data: StoreDump | undefined): void {
    this.reset();
    if (!data) return;
    for (const p of data.proposals) this.proposals.set(p.id, structuredClone(p));
    for (const k of data.idemKeys) this.idemKeys.add(k);
    for (const op of data.operations) this.operations.set(op.beloRef, structuredClone(op));
    for (const [userId, list] of data.envelopes) this.envelopes.set(userId, structuredClone(list));
    for (const id of data.reminded) this.reminded.add(id);
    for (const [userId, list] of data.bills ?? []) this.bills.set(userId, structuredClone(list));
    this.seq = data.seq;
  }

  reset(): void {
    this.proposals.clear();
    this.idemKeys.clear();
    this.operations.clear();
    this.envelopes.clear();
    this.reminded.clear();
    this.bills.clear();
    this.seq = 0;
  }
}
