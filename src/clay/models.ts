/** The clay model that stands for each project, in public/clay/. A project without one still lists fine. */
export const models: Record<string, string> = {
  'care-planner': 'calendar',
  'windows-baseline-checker': 'lock',
  'device-inventory': 'laptop',
  'ledger-migration': 'book',
  'payroll-tax-calculator': 'coin',
  'portfolio-site': 'lens',
};
export const modelFor = (id: string) => (models[id] ? `/clay/${models[id]}.webp` : null);
