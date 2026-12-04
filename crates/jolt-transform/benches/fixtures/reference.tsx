// Reference snippet for the jolt-transform benchmark and p95 budget (BUILD_BRIEF 3.4).
// Synthetic but plausible: about 200 lines of the TypeScript people try in a
// scratchpad, with interfaces, a class, generics, async/await, loops, console
// calls, a few `//?` lines and a little JSX. It is never run, only transformed.

interface User {
  id: number;
  name: string;
  email: string;
  roles: Role[];
  createdAt: Date;
}

type Role = 'admin' | 'editor' | 'viewer';

interface Page<T> {
  items: T[];
  total: number;
  next?: string;
}

enum Status {
  Active = 'active',
  Suspended = 'suspended',
}

const users: User[] = [
  { id: 1, name: 'Ada', email: 'ada@x.dev', roles: ['admin'], createdAt: new Date(2020, 1, 1) },
  { id: 2, name: 'Linus', email: 'linus@x.dev', roles: ['editor'], createdAt: new Date(2021, 5) },
  { id: 3, name: 'Grace', email: 'grace@x.dev', roles: ['viewer'], createdAt: new Date(2019, 8) },
  { id: 4, name: 'Barbara', email: 'barbara@x.dev', roles: ['viewer'], createdAt: new Date(2022) },
];

users.length;

function groupBy<T, K extends PropertyKey>(
  list: readonly T[],
  key: (item: T) => K,
): Record<K, T[]> {
  const groups = {} as Record<K, T[]>;
  for (const item of list) {
    const k = key(item);
    if (!groups[k]) {
      groups[k] = [];
    }
    groups[k].push(item);
  }
  return groups;
}

const byRole = groupBy(users, (u) => u.roles[0]); //?
Object.keys(byRole);

class Cache<K, V> {
  #entries = new Map<K, { value: V; expires: number }>();
  hits = 0;
  misses = 0;

  constructor(private readonly ttl: number) {}

  get(key: K): V | undefined {
    const entry = this.#entries.get(key);
    if (!entry || entry.expires < Date.now()) {
      this.misses++;
      return undefined;
    }
    this.hits++;
    return entry.value;
  }

  set(key: K, value: V): void {
    this.#entries.set(key, { value, expires: Date.now() + this.ttl });
  }

  get size(): number {
    return this.#entries.size;
  }
}

const cache = new Cache<number, User>(60_000);
for (const user of users) {
  cache.set(user.id, user);
}
cache.get(1)?.name;
cache.get(99) ?? 'missing';
console.log('cache size', cache.size);

async function delay(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchPage(page: number, size = 2): Promise<Page<User>> {
  await delay(1);
  const start = page * size;
  const items = users.slice(start, start + size);
  return {
    items,
    total: users.length,
    next: start + size < users.length ? `page=${page + 1}` : undefined,
  };
}

async function fetchAll(): Promise<User[]> {
  const all: User[] = [];
  let page = 0;
  while (true) {
    const result = await fetchPage(page);
    all.push(...result.items);
    if (!result.next) {
      break;
    }
    page++;
  }
  return all; //?
}

const everyone = await fetchAll();
everyone.map((u) => u.name).join(', ');

function initials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

const summary = users.map((u) => ({
  id: u.id,
  initials: initials(u.name),
  admin: u.roles.includes('admin'),
}));
summary.filter((s) => s.admin);

function statusOf(user: User): Status {
  return user.createdAt.getFullYear() < 2020 ? Status.Suspended : Status.Active;
}

const statuses = new Map(users.map((u) => [u.id, statusOf(u)] as const));
statuses.get(3);

type Totals = { [R in Role]: number };

const totals = users.reduce<Totals>(
  (acc, u) => {
    for (const role of u.roles) {
      acc[role] += 1; //?
    }
    return acc;
  },
  { admin: 0, editor: 0, viewer: 0 },
);
console.table(totals);

function fibonacci(n: number): number[] {
  const seq = [0, 1];
  for (let i = 2; i < n; i++) {
    seq.push(seq[i - 1] + seq[i - 2]);
  }
  return seq.slice(0, n);
}

fibonacci(12);

const sorted = [...users].sort((a, b) => a.name.localeCompare(b.name));
sorted.map((u) => u.email);

const UserBadge = ({ user }: { user: User }) => (
  <span className="badge" title={user.email}>
    {initials(user.name)}
  </span>
);

const UserList = ({ list }: { list: User[] }) => (
  <ul>
    {list.map((u) => (
      <li key={u.id}>
        <UserBadge user={u} /> {u.name}
      </li>
    ))}
  </ul>
);

const tree = <UserList list={sorted} />;
tree.type;

const parsed = JSON.parse('{"a":1,"b":[1,2,3]}') as { a: number; b: number[] };
parsed.b.reduce((sum, n) => sum + n, 0);

try {
  JSON.parse('{oops');
} catch (error) {
  console.error('bad json', (error as Error).message);
}

const label = `users: ${users.length}, admins: ${totals.admin}`;
label.toUpperCase();

const words = 'the quick brown fox jumps over the lazy dog'.split(' ');
const counts = new Map<string, number>();
for (const word of words) {
  counts.set(word, (counts.get(word) ?? 0) + 1);
}
[...counts.entries()].filter(([, count]) => count > 1);
Math.max(...words.map((w) => w.length));
