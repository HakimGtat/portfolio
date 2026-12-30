/** Each project's clay model, in public/clay/, and the field of colour its pictures sit on. */
type Field = 'tangerine' | 'grape' | 'teal' | 'sun';
const looks: Record<string, { model: string; field: Field }> = {
  'care-planner': { model: 'calendar', field: 'tangerine' },
  'windows-baseline-checker': { model: 'lock', field: 'grape' },
  'device-inventory': { model: 'laptop', field: 'teal' },
  'ledger-migration': { model: 'book', field: 'sun' },
  'payroll-tax-calculator': { model: 'coin', field: 'teal' },
  applai: { model: 'briefcase', field: 'tangerine' },
  'portfolio-site': { model: 'lens', field: 'grape' },
};
export const lookOf = (id: string) => ({
  model: looks[id] ? `/clay/${looks[id].model}.webp` : null,
  field: looks[id]?.field ?? 'grape',
});
