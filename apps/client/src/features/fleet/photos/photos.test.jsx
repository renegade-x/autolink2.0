import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError, uploadWithProgress } from '../../../lib/api.js';
import { convertHeicToJpeg } from '../../../lib/heic.js';
import { srcSet } from '../../../lib/images.js';
import { queryKeys } from '../../../lib/queryKeys.js';
import { renderWithApp } from '../../../test/render.jsx';
import { ImageUploader } from './ImageUploader.jsx';
import { PHOTO_PROBLEMS, photoFileProblem } from './photoFiles.js';
import { moveId, PhotoGrid } from './PhotoGrid.jsx';

vi.mock('../../../lib/api.js', async (importOriginal) => ({
  ...(await importOriginal()),
  uploadWithProgress: vi.fn(),
}));
vi.mock('../../../lib/heic.js', () => ({ convertHeicToJpeg: vi.fn() }));

const dealer = { id: 'u1', fullName: 'Bilal Ahmed', email: 'b@mail.test', role: 'dealer' };
const urls = (id) => ({
  400: `/uploads/${id}-400.webp`,
  800: `/uploads/${id}-800.webp`,
  1600: `/uploads/${id}-1600.webp`,
});
const photo = (id, position) => ({
  id,
  position,
  isCover: position === 0,
  width: 1600,
  height: 1200,
  urls: urls(id),
});
const car = (images = []) => ({ id: 'v1', status: 'draft', images, photoCount: images.length });
const file = (name, type = 'image/jpeg', size = 1000) => {
  const f = new File(['x'], name, { type });
  Object.defineProperty(f, 'size', { value: size });
  return f;
};
const BAD_TYPE = 'This file is not a JPG, PNG, WebP or AVIF image.';

beforeEach(() => {
  // jsdom has no object URLs; thumbnails only need a string.
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: () => 'blob:preview', revokeObjectURL: () => {} }),
  );
});
afterEach(() => {
  vi.clearAllMocks();
});

describe('photo helpers', () => {
  it.each([
    [file('front.jpg'), null],
    [file('side.png', 'image/png'), null],
    [file('IMG_0001.HEIC', ''), null],
    [file('notes.txt', 'text/plain'), PHOTO_PROBLEMS.type],
    [file('huge.jpg', 'image/jpeg', 10 * 1024 * 1024 + 1), PHOTO_PROBLEMS.size],
  ])('%s → %s', (input, expected) => {
    expect(photoFileProblem(input)).toBe(expected);
  });

  it('builds a srcset for the three widths', () => {
    expect(srcSet(urls('a'))).toBe(
      '/uploads/a-400.webp 400w, /uploads/a-800.webp 800w, /uploads/a-1600.webp 1600w',
    );
  });

  it('moves an id within the order', () => {
    expect(moveId(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moveId(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
  });
});

/** Renders the uploader with the car in the query cache, as the edit page has it. */
function renderUploader(vehicle) {
  const view = renderWithApp(<ImageUploader vehicle={vehicle} />, { user: dealer });
  view.queryClient.setQueryData(queryKeys.vehicle(vehicle.id), vehicle);
  return view;
}

describe('ImageUploader', () => {
  it('shows a per-file error while the other files upload', async () => {
    uploadWithProgress.mockImplementation(async (_path, body) => {
      const name = body.get('photos').name;
      if (name === 'bad.jpg') throw new ApiError(422, 'VALIDATION_ERROR', BAD_TYPE);
      return { vehicle: car([photo('p1', 0)]), added: ['p1'], errors: [] };
    });
    const user = userEvent.setup({ applyAccept: false });
    renderUploader(car());

    await user.upload(screen.getByTestId('photo-input'), [
      file('good.jpg'),
      file('bad.jpg'),
      file('notes.txt', 'text/plain'),
    ]);

    const queue = await screen.findByTestId('photo-queue');
    await waitFor(() => expect(within(queue).getAllByRole('alert')).toHaveLength(2));
    expect(within(queue).getByText(BAD_TYPE)).toBeTruthy();
    expect(within(queue).getByText(PHOTO_PROBLEMS.type)).toBeTruthy();
    expect(within(queue).queryByText('good.jpg')).toBeNull();
    // The client-side reject never reached the server.
    expect(uploadWithProgress).toHaveBeenCalledTimes(2);
    // A 422 will fail again, so it offers no retry.
    expect(screen.queryByTestId(/photo-queue-retry-/)).toBeNull();
  });

  it('offers a retry after a network failure', async () => {
    uploadWithProgress
      .mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'We could not reach AutoLink.'))
      .mockResolvedValueOnce({ vehicle: car([photo('p1', 0)]), added: ['p1'], errors: [] });
    const user = userEvent.setup();
    renderUploader(car());
    await user.upload(screen.getByTestId('photo-input'), [file('front.jpg')]);
    await user.click(await screen.findByTestId(/photo-queue-retry-/));
    await waitFor(() => expect(screen.queryByTestId('photo-queue')).toBeNull());
    expect(uploadWithProgress).toHaveBeenCalledTimes(2);
  });

  it('converts HEIC to JPEG before uploading', async () => {
    convertHeicToJpeg.mockResolvedValue(file('IMG_0001.jpg'));
    uploadWithProgress.mockResolvedValue({
      vehicle: car([photo('p1', 0)]),
      added: ['p1'],
      errors: [],
    });
    const user = userEvent.setup({ applyAccept: false });
    renderUploader(car());
    await user.upload(screen.getByTestId('photo-input'), [file('IMG_0001.HEIC', '')]);
    await waitFor(() => expect(uploadWithProgress).toHaveBeenCalled());
    expect(uploadWithProgress.mock.calls[0][1].get('photos').name).toBe('IMG_0001.jpg');
  });

  it('says so when a HEIC photo cannot be converted', async () => {
    convertHeicToJpeg.mockRejectedValue(new Error('nope'));
    const user = userEvent.setup({ applyAccept: false });
    renderUploader(car());
    await user.upload(screen.getByTestId('photo-input'), [file('IMG_0002.heic', 'image/heic')]);
    expect(await screen.findByText(PHOTO_PROBLEMS.heic)).toBeTruthy();
    expect(uploadWithProgress).not.toHaveBeenCalled();
  });

  it('refuses files beyond the 10-photo limit without uploading them', async () => {
    const nine = Array.from({ length: 9 }, (_, i) => photo(`p${i}`, i));
    const ten = car([...nine, photo('p9', 9)]);
    const view = renderUploader(car(nine));
    uploadWithProgress.mockImplementation(async () => {
      view.queryClient.setQueryData(queryKeys.vehicle('v1'), ten);
      return { vehicle: ten, added: ['p9'], errors: [] };
    });
    const user = userEvent.setup();
    await user.upload(screen.getByTestId('photo-input'), [file('ten.jpg'), file('eleven.jpg')]);
    expect(await screen.findByText(PHOTO_PROBLEMS.full)).toBeTruthy();
    expect(uploadWithProgress).toHaveBeenCalledTimes(1);
  });

  it('gives the last place to the next file when an upload fails', async () => {
    const nine = Array.from({ length: 9 }, (_, i) => photo(`p${i}`, i));
    const ten = car([...nine, photo('p9', 9)]);
    uploadWithProgress.mockImplementation(async (_path, body) => {
      if (body.get('photos').name === 'fake.jpg') {
        throw new ApiError(422, 'VALIDATION_ERROR', BAD_TYPE);
      }
      return { vehicle: ten, added: ['p9'], errors: [] };
    });
    const user = userEvent.setup();
    renderUploader(car(nine));
    await user.upload(screen.getByTestId('photo-input'), [file('fake.jpg'), file('good.jpg')]);
    expect(await screen.findByText(BAD_TYPE)).toBeTruthy();
    await waitFor(() => expect(uploadWithProgress).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(PHOTO_PROBLEMS.full)).toBeNull();
  });

  it('replaces a photo in place', async () => {
    const before = car([photo('a', 0), photo('b', 1)]);
    uploadWithProgress.mockResolvedValue({ vehicle: before });
    const user = userEvent.setup();
    renderUploader(before);
    await user.click(screen.getByTestId('photo-1-replace'));
    await user.upload(screen.getByTestId('photo-replace-input'), file('new.jpg'));
    await waitFor(() => expect(uploadWithProgress).toHaveBeenCalled());
    const [path, body, options] = uploadWithProgress.mock.calls[0];
    expect(path).toBe('/dealer/vehicles/v1/images/b');
    expect(options.method).toBe('PUT');
    expect(body.get('photo').name).toBe('new.jpg');
  });
});

describe('PhotoGrid', () => {
  const images = [photo('a', 0), photo('b', 1), photo('c', 2)];
  const handlers = () => ({
    onReorder: vi.fn(),
    onSetCover: vi.fn(),
    onRemove: vi.fn(),
    onReplace: vi.fn(),
  });

  it('marks the first photo as the cover and moves photos with buttons', async () => {
    const on = handlers();
    renderWithApp(<PhotoGrid images={images} busy={false} {...on} />);
    expect(within(screen.getByTestId('photo-0')).getByTestId('photo-cover-badge')).toBeTruthy();
    expect(screen.getByTestId('photo-0-earlier').disabled).toBe(true);
    await userEvent.click(screen.getByTestId('photo-0-later'));
    expect(on.onReorder).toHaveBeenCalledWith(['b', 'a', 'c']);
    await userEvent.click(screen.getByTestId('photo-2-cover'));
    expect(on.onSetCover).toHaveBeenCalledWith('c');
  });

  it('asks before removing a photo', async () => {
    const on = handlers();
    renderWithApp(<PhotoGrid images={images} busy={false} {...on} />);
    await userEvent.click(screen.getByTestId('photo-1-remove'));
    expect(on.onRemove).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByTestId('photo-remove-confirm'));
    expect(on.onRemove).toHaveBeenCalledWith('b');
  });

  it('serves each photo with a srcset', () => {
    renderWithApp(<PhotoGrid images={images} busy={false} {...handlers()} />);
    const img = screen.getByAltText('Photo 1');
    expect(img.getAttribute('srcset')).toContain('/uploads/a-1600.webp 1600w');
  });
});
