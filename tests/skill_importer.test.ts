import {
  assertSafePublicHttpsUrl,
  expandSkillCandidateUrls,
  parseSkillPayload
} from '../backend/src/services/skills/skill-importer.service';

describe('Skill Importer Service — SSRF Guards & Parsing', () => {
  it('blocks non-HTTPS, loopback, RFC1918 private IPs, metadata IPs, and credentials', async () => {
    const blockedUrls = [
      'http://example.com/skill.md',
      'https://127.0.0.1/skill.md',
      'https://169.254.169.254/latest/meta-data/',
      'https://10.0.0.5/skill.md',
      'https://172.16.4.2/skill.md',
      'https://192.168.1.10/skill.md',
      'https://localhost/skill.md',
      'https://metadata.internal/skill.md',
      'https://user:pass@github.com/a/b/blob/main/SKILL.md',
      'https://github.com:8443/a/b/blob/main/SKILL.md'
    ];

    for (const url of blockedUrls) {
      await expect(assertSafePublicHttpsUrl(url)).rejects.toThrow();
    }
  });

  it('normalizes GitHub blob, tree, repo root, and Gist links to raw URLs', () => {
    expect(
      expandSkillCandidateUrls('https://github.com/vercel/ai/blob/main/skills/audit/SKILL.md')
    ).toEqual(['https://raw.githubusercontent.com/vercel/ai/main/skills/audit/SKILL.md']);

    expect(
      expandSkillCandidateUrls('https://github.com/ivengexnce/bantai')
    ).toEqual([
      'https://raw.githubusercontent.com/ivengexnce/bantai/main/SKILL.md',
      'https://raw.githubusercontent.com/ivengexnce/bantai/master/SKILL.md',
      'https://raw.githubusercontent.com/ivengexnce/bantai/main/skill.md',
      'https://raw.githubusercontent.com/ivengexnce/bantai/main/README.md'
    ]);

    expect(expandSkillCandidateUrls('https://gist.github.com/octocat/123456')).toEqual([
      'https://gist.githubusercontent.com/octocat/123456/raw'
    ]);
  });

  it('parses YAML frontmatter SKILL.md, plain Markdown, and JSON skill payloads', () => {
    const fmParsed = parseSkillPayload(
      [
        '---',
        'name: Clean Code Coach',
        'description: Audits functions for shallow nesting and dead code.',
        '---',
        'Review every function carefully and highlight duplicate logic.'
      ].join('\n'),
      'https://raw.githubusercontent.com/org/repo/main/SKILL.md'
    );
    expect(fmParsed.name).toBe('Clean Code Coach');
    expect(fmParsed.desc).toBe('Audits functions for shallow nesting and dead code.');
    expect(fmParsed.instruction).toBe('Review every function carefully and highlight duplicate logic.');

    const jsonParsed = parseSkillPayload(
      JSON.stringify({
        name: 'SQL Mentor',
        description: 'Explains joins & indexes simply',
        instruction: 'Explain queries using step-by-step execution order.'
      }),
      'https://example.com/sql.json'
    );
    expect(jsonParsed.name).toBe('SQL Mentor');
    expect(jsonParsed.desc).toBe('Explains joins & indexes simply');
    expect(jsonParsed.instruction).toBe('Explain queries using step-by-step execution order.');
  });
});
