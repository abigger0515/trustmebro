import type {
	LocalConflict,
	LocalLoggingSlot,
	LocalSetDraft,
	QueuedOperation,
	SessionLogSnapshot
} from './logging';

export type StoredSnapshot = SessionLogSnapshot & { user_id: string };
export type StoredDraft = LocalSetDraft & { user_id: string };
export type StoredLoggingSlot = LocalLoggingSlot & { user_id: string };
export type StoredConflict = LocalConflict & { user_id: string };
export type StoredQueueItem = QueuedOperation & { user_id: string };

export type LoggingStoreData = {
	snapshots: StoredSnapshot[];
	drafts: StoredDraft[];
	logging_slots: StoredLoggingSlot[];
	conflicts: StoredConflict[];
	queue: StoredQueueItem[];
};

export interface LoggingStore {
	load(userId: string): Promise<LoggingStoreData>;
	saveSnapshot(userId: string, snapshot: SessionLogSnapshot): Promise<void>;
	saveDrafts(userId: string, sessionId: string, drafts: LocalSetDraft[]): Promise<void>;
	saveLoggingSlots(userId: string, sessionId: string, slots: LocalLoggingSlot[]): Promise<void>;
	saveConflicts(userId: string, sessionId: string, conflicts: LocalConflict[]): Promise<void>;
	enqueue(userId: string, operation: QueuedOperation): Promise<void>;
	dequeue(userId: string, idempotencyKey: string): Promise<void>;
	clearUser(userId: string): Promise<void>;
	clearAll(): Promise<void>;
}

function emptyData(): LoggingStoreData {
	return { snapshots: [], drafts: [], logging_slots: [], conflicts: [], queue: [] };
}

function plain<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

export function createMemoryLoggingStore(seed: Partial<LoggingStoreData> = {}): LoggingStore {
	const data: LoggingStoreData = {
		snapshots: [...(seed.snapshots ?? [])],
		drafts: [...(seed.drafts ?? [])],
		logging_slots: [...(seed.logging_slots ?? [])],
		conflicts: [...(seed.conflicts ?? [])],
		queue: [...(seed.queue ?? [])]
	};

	return {
		load(userId) {
			return Promise.resolve({
				snapshots: data.snapshots.filter((row) => row.user_id === userId),
				drafts: data.drafts.filter((row) => row.user_id === userId),
				logging_slots: data.logging_slots.filter((row) => row.user_id === userId),
				conflicts: data.conflicts.filter((row) => row.user_id === userId),
				queue: data.queue.filter((row) => row.user_id === userId)
			});
		},
		saveSnapshot(userId, snapshot) {
			data.snapshots = data.snapshots.filter(
				(row) => !(row.user_id === userId && row.session.id === snapshot.session.id)
			);
			data.snapshots.push({ ...snapshot, user_id: userId });
			return Promise.resolve();
		},
		saveDrafts(userId, sessionId, drafts) {
			data.drafts = data.drafts.filter(
				(row) => !(row.user_id === userId && row.session_id === sessionId)
			);
			data.drafts.push(...drafts.map((draft) => ({ ...draft, user_id: userId })));
			return Promise.resolve();
		},
		saveLoggingSlots(userId, sessionId, slots) {
			data.logging_slots = data.logging_slots.filter(
				(row) => !(row.user_id === userId && row.session_id === sessionId)
			);
			data.logging_slots.push(...slots.map((slot) => ({ ...slot, user_id: userId })));
			return Promise.resolve();
		},
		saveConflicts(userId, sessionId, conflicts) {
			data.conflicts = data.conflicts.filter(
				(row) => !(row.user_id === userId && row.session_id === sessionId)
			);
			data.conflicts.push(...conflicts.map((conflict) => ({ ...conflict, user_id: userId })));
			return Promise.resolve();
		},
		enqueue(userId, operation) {
			data.queue = data.queue.filter(
				(row) => !(row.user_id === userId && row.idempotency_key === operation.idempotency_key)
			);
			data.queue.push({ ...operation, user_id: userId });
			return Promise.resolve();
		},
		dequeue(userId, idempotencyKey) {
			data.queue = data.queue.filter(
				(row) => !(row.user_id === userId && row.idempotency_key === idempotencyKey)
			);
			return Promise.resolve();
		},
		clearUser(userId) {
			data.snapshots = data.snapshots.filter((row) => row.user_id !== userId);
			data.drafts = data.drafts.filter((row) => row.user_id !== userId);
			data.logging_slots = data.logging_slots.filter((row) => row.user_id !== userId);
			data.conflicts = data.conflicts.filter((row) => row.user_id !== userId);
			data.queue = data.queue.filter((row) => row.user_id !== userId);
			return Promise.resolve();
		},
		clearAll() {
			Object.assign(data, emptyData());
			return Promise.resolve();
		}
	};
}

const DB_NAME = 'trustmebro-logging';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open(DB_NAME, DB_VERSION);
		request.onupgradeneeded = () => {
			const db = request.result;
			if (!db.objectStoreNames.contains('snapshots')) {
				db.createObjectStore('snapshots', { keyPath: 'id' });
			}
			if (!db.objectStoreNames.contains('drafts')) {
				db.createObjectStore('drafts', { keyPath: 'id' });
			}
			if (!db.objectStoreNames.contains('logging_slots')) {
				db.createObjectStore('logging_slots', { keyPath: 'id' });
			}
			if (!db.objectStoreNames.contains('conflicts')) {
				db.createObjectStore('conflicts', { keyPath: 'id' });
			}
			if (!db.objectStoreNames.contains('queue')) {
				db.createObjectStore('queue', { keyPath: 'id' });
			}
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error ?? new Error('indexeddb_open_failed'));
	});
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error ?? new Error('indexeddb_request_failed'));
	});
}

async function withStore<T>(
	storeName: string,
	mode: IDBTransactionMode,
	run: (store: IDBObjectStore) => Promise<T> | T
): Promise<T> {
	const db = await openDb();
	try {
		const tx = db.transaction(storeName, mode);
		const store = tx.objectStore(storeName);
		const result = await run(store);
		await new Promise<void>((resolve, reject) => {
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error ?? new Error('indexeddb_tx_failed'));
			tx.onabort = () => reject(tx.error ?? new Error('indexeddb_tx_aborted'));
		});
		return result;
	} finally {
		db.close();
	}
}

async function readAll<T>(storeName: string): Promise<T[]> {
	return withStore(storeName, 'readonly', async (store) => {
		return (await requestToPromise(store.getAll())) as T[];
	});
}

export function createIndexedDbLoggingStore(): LoggingStore {
	return {
		async load(userId) {
			const [snapshots, drafts, logging_slots, conflicts, queue] = await Promise.all([
				readAll<StoredSnapshot & { id: string }>('snapshots'),
				readAll<StoredDraft & { id: string }>('drafts'),
				readAll<StoredLoggingSlot & { id: string }>('logging_slots'),
				readAll<StoredConflict & { id: string }>('conflicts'),
				readAll<StoredQueueItem & { id: string }>('queue')
			]);
			return {
				snapshots: snapshots.filter((row) => row.user_id === userId),
				drafts: drafts.filter((row) => row.user_id === userId),
				logging_slots: logging_slots.filter((row) => row.user_id === userId),
				conflicts: conflicts.filter((row) => row.user_id === userId),
				queue: queue
					.filter((row) => row.user_id === userId)
					.sort((a, b) => a.created_at.localeCompare(b.created_at))
			};
		},
		async saveSnapshot(userId, snapshot) {
			await withStore('snapshots', 'readwrite', (store) => {
				store.put(
					plain({
						...snapshot,
						user_id: userId,
						id: `${userId}:${snapshot.session.id}`
					})
				);
			});
		},
		async saveDrafts(userId, sessionId, drafts) {
			const existing = await readAll<StoredDraft & { id: string }>('drafts');
			await withStore('drafts', 'readwrite', (store) => {
				for (const row of existing) {
					if (row.user_id === userId && row.session_id === sessionId) store.delete(row.id);
				}
				for (const draft of drafts) {
					store.put(
						plain({ ...draft, user_id: userId, id: `${userId}:${sessionId}:${draft.key}` })
					);
				}
			});
		},
		async saveLoggingSlots(userId, sessionId, slots) {
			const existing = await readAll<StoredLoggingSlot & { id: string }>('logging_slots');
			await withStore('logging_slots', 'readwrite', (store) => {
				for (const row of existing) {
					if (row.user_id === userId && row.session_id === sessionId) store.delete(row.id);
				}
				for (const slot of slots) {
					store.put(
						plain({
							...slot,
							user_id: userId,
							id: `${userId}:${sessionId}:${slot.participant_id}:${slot.slot_id}`
						})
					);
				}
			});
		},
		async saveConflicts(userId, sessionId, conflicts) {
			const existing = await readAll<StoredConflict & { id: string }>('conflicts');
			await withStore('conflicts', 'readwrite', (store) => {
				for (const row of existing) {
					if (row.user_id === userId && row.session_id === sessionId) store.delete(row.id);
				}
				for (const conflict of conflicts) {
					store.put(
						plain({
							...conflict,
							user_id: userId,
							id: `${userId}:${conflict.id}`
						})
					);
				}
			});
		},
		async enqueue(userId, operation) {
			await withStore('queue', 'readwrite', (store) => {
				store.put(
					plain({
						...operation,
						user_id: userId,
						id: `${userId}:${operation.idempotency_key}`
					})
				);
			});
		},
		async dequeue(userId, idempotencyKey) {
			await withStore('queue', 'readwrite', (store) => {
				store.delete(`${userId}:${idempotencyKey}`);
			});
		},
		async clearUser(userId) {
			const stores = ['snapshots', 'drafts', 'logging_slots', 'conflicts', 'queue'] as const;
			for (const storeName of stores) {
				const rows = await readAll<{ id: string; user_id: string }>(storeName);
				await withStore(storeName, 'readwrite', (store) => {
					for (const row of rows) {
						if (row.user_id === userId) store.delete(row.id);
					}
				});
			}
		},
		async clearAll() {
			const stores = ['snapshots', 'drafts', 'logging_slots', 'conflicts', 'queue'] as const;
			for (const storeName of stores) {
				await withStore(storeName, 'readwrite', (store) => {
					store.clear();
				});
			}
		}
	};
}

let store: LoggingStore | null = null;

export function getLoggingStore(): LoggingStore {
	if (!store) {
		store =
			typeof indexedDB === 'undefined' ? createMemoryLoggingStore() : createIndexedDbLoggingStore();
	}
	return store;
}

export function setLoggingStore(next: LoggingStore | null): void {
	store = next;
}
