const columns = {
  company: 'companyName',
  role: 'jobTitle',
  status: 'status',
  location: 'location',
  source: 'jobSource',
  category: 'category',
  employmenttype: 'employmentType',
  workmode: 'workMode',
  salary: 'salaryAmount',
  currency: 'salaryCurrency',
  appliedat: 'appliedAt',
  deadline: 'deadline',
  priority: 'priority',
  applicationurl: 'applicationUrl',
};

export function parseApplicationsCsv(input) {
  const source = input.trim();
  const field = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r\n|[\r\n]|$)/y;
  const rows = [];
  let row = [];
  while (field.lastIndex < source.length) {
    const match = field.exec(source);
    if (!match) throw new Error('Invalid CSV. Check the quotation marks in each row.');
    row.push((match[1]?.replaceAll('""', '"') ?? match[2]).trim());
    if (match[3] !== ',') {
      if (row.some(Boolean)) rows.push(row);
      row = [];
    }
  }
  if (row.some(Boolean)) rows.push(row);

  const header = rows[0]?.map((label) => label.toLowerCase().replaceAll(/[^a-z]/g, ''));
  const hasHeader = header?.[0] === 'company' && header[1] === 'role';
  const fields = hasHeader
    ? header.map((label) => Object.hasOwn(columns, label) ? columns[label] : undefined)
    : ['companyName', 'jobTitle', 'status', 'location', 'jobSource'];
  return (hasHeader ? rows.slice(1) : rows).map((cells, index) => {
    const values = Object.fromEntries(fields.flatMap((name, column) => (
      name && cells[column] ? [[name, cells[column]]] : []
    )));
    if (!values.companyName || !values.jobTitle) {
      throw new Error(`Missing company or role in CSV row ${index + (hasHeader ? 2 : 1)}.`);
    }
    return {
      ...values,
      status: values.status?.toUpperCase().replaceAll(/[\s-]+/g, '_') || 'APPLIED',
      jobSource: values.jobSource || 'CSV Import',
    };
  });
}
