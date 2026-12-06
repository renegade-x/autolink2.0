import { Dialog } from './Dialog.jsx';

/**
 * Centred dialog. Focus is trapped; Escape or the scrim closes it; focus returns
 * to the element that opened it.
 * @param {{ open: boolean, onClose: () => void, title: string, description?: string,
 *   children?: import('react').ReactNode, footer?: import('react').ReactNode,
 *   'data-testid'?: string }} props
 */
export function Modal({ 'data-testid': testId, ...props }) {
  return <Dialog placement="center" testId={testId} {...props} />;
}
