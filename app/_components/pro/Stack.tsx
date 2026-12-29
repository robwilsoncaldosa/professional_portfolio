import { ALSO_USED, STACK, STACK_PLACES } from '@/config/stack.config';

export default function Stack() {
  return (
    <section id="stack" data-surface className="on-ink shell relative pb-24 pt-24 lg:pb-36 lg:pt-36" aria-labelledby="stack-title">
      <div className="grid gap-8 lg:grid-cols-12">
        <h2 id="stack-title" className="t-section lg:col-span-8">
          The stack, and where it was tested.
        </h2>
        <p className="t-lead text-ash lg:col-span-4 lg:self-end">
          Each skill, matched to the jobs and projects where I used it. If nothing backs it up, it is not listed.
        </p>
      </div>

      <table className="mt-14 w-full border-collapse text-left lg:mt-20">
        <thead className="hidden md:table-header-group">
          <tr className="border-b-2 border-bone">
            <th scope="col" className="pb-3 font-bold">
              <span className="sr-only">Skill</span>
            </th>
            {STACK_PLACES.map(({ id, name }) => (
              <th key={id} scope="col" className="w-[13.5%] pb-3 pr-3 align-bottom font-bold leading-tight">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        {STACK.map((group) => (
          <tbody key={group.name}>
            <tr>
              <th scope="rowgroup" colSpan={STACK_PLACES.length + 1} className="pb-2 pt-9 text-field">
                <span className="text-xl font-bold [font-stretch:112%]">{group.name}</span>
              </th>
            </tr>
            {group.skills.map(({ label, places }) => (
              <tr
                key={label}
                className="group/row block border-t border-seam py-3 transition-colors duration-150 md:table-row md:py-0 [@media(hover:hover)]:hover:bg-seam"
              >
                <th scope="row" className="block font-semibold md:table-cell md:py-3 md:text-lg">
                  {label}
                </th>
                {STACK_PLACES.map(({ id, name }) => {
                  const used = places.includes(id);
                  return (
                    <td key={id} className={`${used ? 'mr-3 inline' : 'hidden'} text-ash md:mr-0 md:table-cell md:py-3`}>
                      {used ? (
                        <>
                          <span className="md:sr-only">{name}</span>
                          <span aria-hidden className="hidden h-4 w-4 bg-field md:block" />
                        </>
                      ) : (
                        <span aria-hidden className="block h-4 w-4 shadow-[inset_0_0_0_1px_var(--seam)]" />
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
      <p className="mt-8 text-ash">Also worked with {new Intl.ListFormat('en').format(ALSO_USED)}.</p>
    </section>
  );
}
