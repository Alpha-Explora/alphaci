import { criteriaLines } from '../../model/criteria-rules';

export function CriteriaList({ criteria }: Readonly<{ criteria: string }>) {
  return (
    <ul className="story-criteria">
      {criteriaLines(criteria).map(({ keyword, text, startsGroup }, index) => (
        <li
          key={`${String(index)}:${text}`}
          data-plain={keyword === null || undefined}
          data-group={startsGroup || undefined}
        >
          {keyword ? <strong>{keyword} </strong> : null}
          {text}
        </li>
      ))}
    </ul>
  );
}
