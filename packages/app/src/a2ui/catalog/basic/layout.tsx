import { Fragment, type ReactNode } from 'react';
import { createComponentImplementation } from '@a2ui/react';
import { CardApi, ColumnApi, DividerApi, RowApi } from '@a2ui/web_core/v1_0';

type ChildRef = string | { id: string; basePath: string };

function renderChildren(children: ChildRef[] | undefined, buildChild: (id: string, basePath?: string) => ReactNode) {
  return (children ?? []).map((c, i) => (
    <Fragment key={typeof c === 'string' ? c : `${c.id}:${c.basePath}:${i}`}>
      {typeof c === 'string' ? buildChild(c) : buildChild(c.id, c.basePath)}
    </Fragment>
  ));
}

const justifyMap: Record<string, string> = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  spaceBetween: 'space-between',
  spaceAround: 'space-around',
  spaceEvenly: 'space-evenly',
  stretch: 'stretch',
};
const alignMap: Record<string, string> = { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch' };

export const Column = createComponentImplementation(ColumnApi, ({ props, buildChild }) => (
  <div
    className="cp-column"
    style={{ justifyContent: justifyMap[props.justify ?? 'start'], alignItems: alignMap[props.align ?? 'stretch'] }}
  >
    {renderChildren(props.children as ChildRef[], buildChild)}
  </div>
));

export const Row = createComponentImplementation(RowApi, ({ props, buildChild }) => (
  <div
    className="cp-row"
    style={{ justifyContent: justifyMap[props.justify ?? 'start'], alignItems: alignMap[props.align ?? 'stretch'] }}
  >
    {renderChildren(props.children as ChildRef[], buildChild)}
  </div>
));

export const Card = createComponentImplementation(CardApi, ({ props, buildChild }) => (
  <section className="cp-card">{props.child ? buildChild(props.child as string) : null}</section>
));

export const Divider = createComponentImplementation(DividerApi, ({ props }) => (
  <hr className={props.axis === 'vertical' ? 'cp-divider cp-divider-v' : 'cp-divider'} />
));
