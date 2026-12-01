import { company } from '../../../content/case/company';
import { docById } from '../../../content/case/documents';
import { fmtShortDate, money } from '../../engine/format';
import type { PurchaseOrderDoc } from '../../engine/types';
import { Icon, Markdown, Modal } from '../common';
import { useLesson } from '../lesson/LessonContext';

/** An accessible HTML rendering of a purchase order. Text is real and selectable. */
export function PurchaseOrder({ doc }: { doc: PurchaseOrderDoc }) {
  const smudged = new Set(doc.smudged ?? []);
  const total = doc.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  const cell = (i: number, field: string, content: string) =>
    smudged.has(`${i}:${field}`) ? (
      <span className="smudge" title="This part of the scan is smudged">
        {content}
        <span className="sr-only"> (smudged on the scan)</span>
      </span>
    ) : (
      content
    );
  return (
    <article className={`po ${doc.condition === 'faxed' ? 'faxed' : ''}`} aria-label={`Purchase order ${doc.poNumber} from ${doc.customerAsWritten}`}>
      {doc.condition === 'faxed' && <div className="fax-strip">FAX · {fmtShortDate(doc.date)} · PAGE 1/1</div>}
      <header className="po-head">
        <div>
          <div className="po-company">{doc.billTo[0]}</div>
          {doc.billTo.slice(1).map((l) => (
            <div key={l}>{l}</div>
          ))}
        </div>
        <div className="po-title">
          <div className="po-word">PURCHASE ORDER</div>
          <dl>
            <dt>PO number</dt>
            <dd>{doc.poNumber}</dd>
            <dt>Date</dt>
            <dd>{fmtShortDate(doc.date)}</dd>
            {doc.requestedDelivery && (
              <>
                <dt>Deliver by</dt>
                <dd>{fmtShortDate(doc.requestedDelivery)}</dd>
              </>
            )}
          </dl>
        </div>
      </header>
      {doc.revision && <div className="po-revision">{doc.revision}</div>}
      <div className="po-parties">
        <div>
          <div className="po-label">Vendor</div>
          <div>{company.name}</div>
          <div>{company.ordersInbox}</div>
        </div>
        <div>
          <div className="po-label">Ship to</div>
          {(doc.shipTo ?? doc.billTo).map((l) => (
            <div key={l}>{l}</div>
          ))}
        </div>
        <div>
          <div className="po-label">Buyer</div>
          <div>{doc.buyer.name}</div>
          <div>{doc.buyer.email}</div>
        </div>
      </div>
      <table className="po-lines">
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col">Description</th>
            <th scope="col" className="num">
              Qty
            </th>
            <th scope="col" className="num">
              Unit price
            </th>
            <th scope="col" className="num">
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          {doc.lines.map((l, i) => (
            <tr key={i}>
              <td className="mono">{cell(i, 'sku', l.sku)}</td>
              <td>{l.description}</td>
              <td className="num">{cell(i, 'qty', String(l.qty))}</td>
              <td className="num">{cell(i, 'unitPrice', money(l.unitPrice))}</td>
              <td className="num">{money(l.qty * l.unitPrice)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={4} className="num">
              Total
            </td>
            <td className="num strong">{money(total)}</td>
          </tr>
        </tfoot>
      </table>
      {doc.notes && (
        <p className="po-notes">
          <span className="po-label">Notes</span> {doc.notes}
        </p>
      )}
      <footer className="po-foot">
        <span>Terms: {doc.terms ?? 'Net 30'}</span>
        <span>Authorized by {doc.buyer.name}</span>
      </footer>
    </article>
  );
}

export function DocumentBody({ id }: { id: string }) {
  const doc = docById(id);
  if (doc.kind === 'note') {
    return (
      <article className="note-doc">
        <h3>{doc.title}</h3>
        <Markdown text={doc.body} />
      </article>
    );
  }
  return <PurchaseOrder doc={doc as PurchaseOrderDoc} />;
}

export function AttachmentChip({ id, compact }: { id: string; compact?: boolean }) {
  const { openDoc } = useLesson();
  const doc = docById(id);
  return (
    <button className={`attachment ${compact ? 'compact' : ''}`} onClick={() => openDoc(id)}>
      <Icon name="doc" size={14} />
      <span>{doc.filename}</span>
    </button>
  );
}

export function DocumentModal() {
  const { doc, openDoc } = useLesson();
  if (!doc) return null;
  const d = docById(doc);
  return (
    <Modal title={d.filename} onClose={() => openDoc(undefined)} wide>
      <DocumentBody id={doc} />
    </Modal>
  );
}
