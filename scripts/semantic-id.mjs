// semantic-id/1. A kind identifies an artifact, never its state, owner or layer.
export const traceKinds = Object.freeze(['user_order', 'requirement', 'specification', 'adr',
  'domain_rule', 'architecture_constraint', 'implementation_constraint', 'contract']);
const vocabulary = new Map([...traceKinds, 'work_package', 'verification', 'compact', 'evidence',
  'review', 'release_readiness', 'scope', 'claim', 'person', 'system', 'container', 'component',
  'relationship', 'scenario', 'comparison'].map(type => [type, type.replaceAll('_', '-')]));
vocabulary.set('spec', 'specification');
// "implementation" would also match every "implementation-constraint" ID.
vocabulary.set('implementation', 'implementation-record');
const kinds = new Set(vocabulary.values());

function kindOf(type) {
  const kind = vocabulary.get(type) ?? type;
  if (!kinds.has(kind)) throw new Error('Unknown semantic ID kind');
  return kind;
}

export function validateItem(id) {
  if (typeof id !== 'string' || id.length > 96 || !/^[a-z][a-z0-9]*(?:-[a-z][a-z0-9]*)*$/u.test(id))
    throw new Error('Invalid semantic slug');
  return id;
}

export function parseId(id) {
  if (typeof id !== 'string' || id.length > 96) throw new Error('Invalid semantic ID');
  const match = /^([^_]+)__([^_]+?)--([a-z0-9-]+)$/u.exec(id);
  if (!match) throw new Error('Expected semantic-id/1');
  const [, domain, subject, suffix] = match;
  validateItem(domain);
  validateItem(subject);
  for (const kind of kinds) {
    if (suffix === kind) return { domain, subject, kind };
    if (suffix.startsWith(kind + '-'))
      return { domain, subject, kind, qualifier:validateItem(suffix.slice(kind.length + 1)) };
  }
  throw new Error('Unknown semantic ID kind');
}

export function validateId(id, type) {
  const { kind } = parseId(id);
  if (type !== undefined && kind !== kindOf(type)) throw new Error('Semantic ID kind mismatch');
  return id;
}

export function formatId({ domain, subject, kind, qualifier }) {
  const end = qualifier === undefined ? '' : '-' + validateItem(qualifier);
  return validateId(validateItem(domain) + '__' + validateItem(subject) + '--' + kindOf(kind) + end, kind);
}
