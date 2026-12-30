import { hydrateFixture } from '../support/hydrateFixture';

const source = [
  'z.cls.draw Counter',
  '  z.cls.attr count default=0',
  '  z.cls.method increment',
  '    (( ++count ))',
  '    print "$1"',
  '  z.cls.method.defined',
  '  z.cls.method value \'"$self.count.get"\'',
  '  z.cls.drew',
  'z.cls.new Counter object',
  '',
].join('\n');

function fixture(content = source) {
  return hydrateFixture({
    file: 'classes.zsh',
    content,
  });
}

export const ClassFixture = { fixture, source };
