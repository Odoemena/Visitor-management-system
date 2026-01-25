type StoredValue = unknown;

const store = new Map<string, StoredValue>();

export const get = async (key: string) => {
  return store.get(key) ?? null;
};

export const set = async (key: string, value: StoredValue) => {
  store.set(key, value);
};

export const getByPrefix = async (prefix: string) => {
  const results: StoredValue[] = [];
  for (const [key, value] of store.entries()) {
    if (key.startsWith(prefix)) {
      results.push(value);
    }
  }
  return results;
};
