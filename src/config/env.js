export function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing environment setting: ${name}`);
  return value;
}
