// A thrown error appears at its line and in the console.
type User = { name: string; email?: string };
const user: User = { name: 'Ada' };
user.name.length;

function domain(email: string) {
  return email.split('@')[1].toLowerCase();
}

domain(user.email as string);
