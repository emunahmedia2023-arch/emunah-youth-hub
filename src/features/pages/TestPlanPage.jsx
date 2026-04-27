import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  RefreshCcw,
  Rocket,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

const STORAGE_KEY = 'emunah_youth_v1_test_plan';

const testSections = [
  {
    id: 'auth',
    title: 'Authentication and roles',
    items: [
      'Super Admin can log in',
      'Youth Admin can log in',
      'Committee member can log in',
      'Youth member can access portal',
      'User without role shows no workspace access',
      'Sign out works correctly',
    ],
  },
  {
    id: 'admin',
    title: 'Admin workspace',
    items: [
      'Dashboard loads without errors',
      'Youth Members page loads',
      'Create youth member works',
      'Edit youth member works',
      'Committee member cannot delete youth member',
      'Youth Admin / Super Admin can delete when allowed',
    ],
  },
  {
    id: 'growth',
    title: 'Growth and care modules',
    items: [
      'Bible Study page loads',
      'Create Bible study group works',
      'Create Bible study session works',
      'Attendance tracking works',
      'Follow-Up page loads',
      'Prayer Requests page loads',
      'Serving Teams page loads',
      'Discipleship page loads',
    ],
  },
  {
    id: 'communication',
    title: 'Communication and content',
    items: [
      'Programs page loads',
      'Create program works',
      'Upload program poster works',
      'Announcements page loads',
      'Create announcement works',
      'Upload announcement image works',
      'E-Library page loads',
      'Create library category works',
      'Create library resource works',
      'Upload PDF/audio/image works',
      'Devotional creation works',
      'Storage manager shows uploaded files',
    ],
  },
  {
    id: 'portal',
    title: 'Youth portal',
    items: [
      'Portal home loads',
      'Portal programs page loads',
      'Youth can register for program',
      'Youth can cancel registration',
      'Portal resources page loads',
      'Youth can bookmark resource',
      'Youth can mark resource completed',
      'Portal devotionals page loads',
      'Portal prayer page loads',
      'Youth can submit prayer request',
      'My Journey page shows youth activity',
    ],
  },
  {
    id: 'adminPortal',
    title: 'Portal activity and care',
    items: [
      'Portal Activity page loads',
      'Program registrations appear in admin inbox',
      'Prayer submissions appear in admin inbox',
      'Resource bookmarks appear in admin inbox',
      'Completed resources appear in admin inbox',
      'Leader can mark prayer as praying',
      'Leader can mark prayer as answered',
      'Leader can set care status',
      'Leader can assign care to another leader',
      'Leader can add internal care note',
    ],
  },
  {
    id: 'production',
    title: 'Production readiness',
    items: [
      'System Check shows 0 errors',
      'Supabase Storage buckets exist',
      '.env is not committed to GitHub',
      'Production environment variables are ready',
      'Supabase backups plan is decided',
      'Frontend deployment target is selected',
      'Final browser test done on Chrome',
      'Final browser test done on mobile size',
    ],
  },
];

function makeItemId(sectionId, item) {
  return `${sectionId}:${item}`;
}

function loadSavedChecks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (!raw) return {};

    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function saveChecks(value) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
}

export default function TestPlanPage() {
  const [checked, setChecked] = useState(loadSavedChecks);

  const allItems = useMemo(
    () =>
      testSections.flatMap((section) =>
        section.items.map((item) => ({
          sectionId: section.id,
          item,
          id: makeItemId(section.id, item),
        }))
      ),
    []
  );

  const checkedCount = allItems.filter((item) => checked[item.id]).length;
  const totalCount = allItems.length;
  const percentage =
    totalCount === 0 ? 0 : Math.round((checkedCount / totalCount) * 100);

  function toggleItem(id) {
    setChecked((current) => {
      const next = {
        ...current,
        [id]: !current[id],
      };

      saveChecks(next);

      return next;
    });
  }

  function markSection(section) {
    setChecked((current) => {
      const next = { ...current };

      section.items.forEach((item) => {
        next[makeItemId(section.id, item)] = true;
      });

      saveChecks(next);

      return next;
    });
  }

  function resetChecklist() {
    const confirmed = window.confirm('Reset the whole V1 test checklist?');

    if (!confirmed) return;

    localStorage.removeItem(STORAGE_KEY);
    setChecked({});
  }

  const isComplete = checkedCount === totalCount;

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <p className="eyebrow">Final Testing</p>
          <h1>V1 test plan</h1>
          <p className="muted">
            Use this checklist for the final click-through test before calling
            Emunah Youth Hub V1 complete.
          </p>
        </div>

        <div className="page-actions">
          <button className="ghost-button" onClick={resetChecklist}>
            <RefreshCcw size={17} />
            Reset
          </button>
        </div>
      </div>

      <div className={isComplete ? 'test-hero complete' : 'test-hero'}>
        <div>
          <p className="eyebrow">Progress</p>
          <h2>{percentage}% tested</h2>
          <p>
            {checkedCount} of {totalCount} checks completed.
          </p>
        </div>

        <div className="test-score-card">
          {isComplete ? <Rocket size={34} /> : <ClipboardCheck size={34} />}
          <span>{isComplete ? 'Ready' : 'Testing'}</span>
          <strong>{checkedCount}/{totalCount}</strong>
          <p>{isComplete ? 'V1 test pass complete' : 'manual checks done'}</p>
        </div>
      </div>

      {isComplete && (
        <div className="success-box">
          All manual V1 checks are complete. If System Check is also green, V1
          can be considered complete for local/admin testing.
        </div>
      )}

      <div className="test-section-grid">
        {testSections.map((section) => {
          const sectionTotal = section.items.length;
          const sectionDone = section.items.filter(
            (item) => checked[makeItemId(section.id, item)]
          ).length;

          return (
            <article className="test-section-card" key={section.id}>
              <div className="test-section-header">
                <div>
                  <p className="eyebrow">{section.title}</p>
                  <h2>
                    {sectionDone}/{sectionTotal}
                  </h2>
                </div>

                <button
                  className="ghost-button"
                  onClick={() => markSection(section)}
                >
                  <CheckCircle2 size={16} />
                  Mark Section Done
                </button>
              </div>

              <div className="test-check-list">
                {section.items.map((item) => {
                  const id = makeItemId(section.id, item);
                  const isChecked = Boolean(checked[id]);

                  return (
                    <label
                      className={isChecked ? 'test-check checked' : 'test-check'}
                      key={id}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleItem(id)}
                      />

                      <span>
                        {isChecked ? (
                          <CheckCircle2 size={18} />
                        ) : (
                          <ShieldCheck size={18} />
                        )}
                      </span>

                      <strong>{item}</strong>
                    </label>
                  );
                })}
              </div>
            </article>
          );
        })}
      </div>

      <div className="portal-closing-strip">
        <Sparkles size={20} />
        <span>
          When this checklist reaches 100% and System Check stays green, we can
          call V1 complete.
        </span>
      </div>
    </section>
  );
}