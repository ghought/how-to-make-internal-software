import { useEffect, useMemo } from 'react';
import { emailById } from '../../content/case/emails';
import { seedDesign } from '../../content/case/seed-workspace';
import { lessons } from '../course/content';
import { activeTotal, orderTotal, runScenario } from '../engine/engine';
import { fmtTime, money } from '../engine/format';
import { Link } from '../router';
import { ActiveStoreProvider, useCourseStore } from '../state/store';
import { Icon, Pill, StatusBadge } from './common';
import { CourseMapList, TopBar } from './TopBar';

export function Home() {
  const course = useCourseStore();
  const { state } = course;
  const started = Object.keys(state.lessons).length > 0;
  const resumeTo = state.lastLesson ?? 1;
  const preview = useMemo(() => runScenario(seedDesign(), 'l3-pdf'), []);
  useEffect(() => {
    document.title = 'How to Make Internal Software';
  }, []);

  return (
    <ActiveStoreProvider value={course}>
      <div className="app-shell paper">
        <TopBar />
        <main id="main" className="home">
          <section className="hero">
            <p className="eyebrow">A hands-on course by Garrett</p>
            <h1>How to Make Internal Software</h1>
            <p className="lede">
              For the person who knows how the work actually gets done. You join Fernhill Supply, a small fictional wholesaler whose order tracker
              keeps getting things wrong. You’ll watch how orders really arrive, build better software by describing what you want, run it against a
              real-feeling inbox, and see it hold up, or not, during a simulated workday.
            </p>
            <p className="lede-2">Six lessons. Everything happens in your browser. No videos, no sign-up.</p>
            <div className="row gap wrap cta">
              {started ? (
                <Link className="btn primary large" to={`/lesson/${resumeTo}`}>
                  Resume Lesson {resumeTo} <Icon name="arrow" />
                </Link>
              ) : (
                <Link className="btn primary large" to="/lesson/1">
                  Start the course <Icon name="arrow" />
                </Link>
              )}
              <Link className="btn large" to="/try/keep-the-pdf">
                Try a lesson
              </Link>
              {started && (
                <Link className="link-btn" to="/lesson/1">
                  Start from Lesson 1
                </Link>
              )}
            </div>
            <p className="small muted">“Try a lesson” opens Lesson 3 with its own workspace. It won’t affect your course progress.</p>
          </section>

          <section className="preview" aria-label="A preview of the case">
            <div className="preview-head">
              <h2>Juniper sent one purchase order.</h2>
              <p>
                The tracker shows three orders worth <strong>{money(activeTotal(preview))}</strong>. Lesson 3 is about why, and what to change.
              </p>
            </div>
            <div className="preview-grid">
              <div className="preview-card">
                <div className="preview-card-title">
                  <Icon name="mail" /> orders@fernhill.example
                </div>
                <ul className="plain">
                  {['m-4471', 'm-4471-fwd', 'm-4471-rev'].map((id) => {
                    const e = emailById(id);
                    return (
                      <li key={id} className="preview-mail">
                        <div className="row between">
                          <strong>{e.from.name}</strong>
                          <span className="small muted">{fmtTime(e.date)}</span>
                        </div>
                        <div className="small">{e.subject}</div>
                        <div className="small muted">
                          <Icon name="clip" size={11} /> {e.attachments.map((a) => a.replace('po-', 'PO ').replace('-r1', ' rev 1')).join(', ')}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div className="preview-arrow" aria-hidden>
                <Icon name="arrow" size={22} />
              </div>
              <div className="preview-card">
                <div className="preview-card-title">
                  <Icon name="table" /> Order tracker · Orders
                </div>
                <table className="grid compact">
                  <thead>
                    <tr>
                      <th scope="col">PO</th>
                      <th scope="col">Customer</th>
                      <th scope="col" className="num">
                        Qty
                      </th>
                      <th scope="col" className="num">
                        Total
                      </th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.orders.map((o) => (
                      <tr key={o.id}>
                        <td className="mono">{o.poNumber}</td>
                        <td>Juniper</td>
                        <td className="num">{o.lines[0].qty}</td>
                        <td className="num">{money(orderTotal(o))}</td>
                        <td>
                          <StatusBadge status={o.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={3}>Active total</td>
                      <td className="num strong">{money(activeTotal(preview))}</td>
                      <td>
                        <Pill tone="bad" icon="alert">
                          Should be $630
                        </Pill>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </section>

          <section className="principles">
            <h2>What you’ll practice</h2>
            <ul>
              <li>Watch how people do the work before designing anything.</li>
              <li>Keep the parts that already work. If customers like emailing PDFs, start there.</li>
              <li>Give each business fact one home, and decide who owns it.</li>
              <li>Build the smallest complete workflow someone can actually use.</li>
              <li>Let AI read documents, and decide carefully what it may do on its own.</li>
              <li>Make duplicates, revisions, and failures visible, and make retrying them safe.</li>
            </ul>
          </section>

          <section className="map-section" id="course-map">
            <h2>Course map</h2>
            <CourseMapList />
            <p className="small muted">
              {lessons.length} lessons, about {lessons.reduce((s, l) => s + l.minutes, 0)} minutes total. Your progress is saved in this browser.
            </p>
          </section>

          <footer className="home-foot small muted">
            Fernhill Supply Co., its people, customers, documents, and figures are fictional. All email, Slack, and records exist only inside the simulation.
          </footer>
        </main>
      </div>
    </ActiveStoreProvider>
  );
}
