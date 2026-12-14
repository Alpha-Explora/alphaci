import { detectNodeProjectType } from './existing-repos.service.js';

describe('detectNodeProjectType', () => {
  it('reads the stack from dependencies and devDependencies', () => {
    expect(detectNodeProjectType('{"dependencies":{"next":"16.0.0"}}')).toBe(
      'nextjs',
    );
    expect(
      detectNodeProjectType('{"devDependencies":{"@nestjs/core":"11.0.0"}}'),
    ).toBe('nestjs');
  });

  it('says nothing about a package.json that is not an object', () => {
    // `null` used to pass JSON.parse and then throw reading `.dependencies`.
    expect(detectNodeProjectType('null')).toBeNull();
    expect(detectNodeProjectType('[]')).toBeNull();
    expect(detectNodeProjectType('{')).toBeNull();
  });

  it('says nothing when a dependency map is not an object', () => {
    expect(detectNodeProjectType('{"dependencies":"next"}')).toBeNull();
  });
});
