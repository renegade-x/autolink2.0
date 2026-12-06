import { Dialog } from './Dialog.jsx';

/**
 * Panel that slides up from the bottom on mobile and floats centred near the
 * bottom on wider screens. Same focus behaviour as Modal.
 * @param {{ open: boolean, onClose: () => void, title: string, description?: string,
 *   children: import('react').ReactNode, footer?: import('react').ReactNode,
 *   'data-testid'?: string }} props
 */
export function Sheet({ 'data-testid': testId, ...props }) {
  return <Dialog placement="bottom" testId={testId} {...props} />;
}
