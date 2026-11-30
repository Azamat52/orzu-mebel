import { useEffect, useState } from 'react';
import * as api from '../lib/api';
import { reportError as message } from '../lib/feedback';
import { type Product } from '../types';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Modal } from '../ui/Modal';
import { ProductImage } from '../ui/ProductImage';
import { Textarea } from '../ui/textarea';
export function ProductEditor({
  product,
  close,
  saved,
}: {
  product: Product;
  close: () => void;
  saved: () => Promise<void>;
}) {
  const [categories, setCategories] = useState<import('../types').Category[]>([]);
  useEffect(() => {
    void api.getCategories(true).then(setCategories).catch(message);
  }, []);
  const [imageUrl, setImageUrl] = useState(product.image);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <Modal
      wide
      title={product.name ? 'Mahsulotni tahrirlash' : 'Yangi mahsulot'}
      onClose={close}
    >
      <form
        aria-busy={busy}
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          const f = new FormData(e.currentTarget);
          const image = String(f.get('image'));
          try {
            if (image && !image.startsWith('/images/') && !/^https:\/\//.test(image))
              throw new Error('Rasm uchun HTTPS havola yoki /images/ yo‘lini kiriting.');
            const price = Number(f.get('price')),
              old = Number(f.get('old_price')) || null;
            if (old && old <= price)
              throw new Error('Eski narx amaldagi narxdan katta bo‘lishi kerak.');
            await api.saveProduct({
              ...product,
              name: String(f.get('name')).trim(),
              category: String(f.get('category')).trim(),
              price,
              old_price: old,
              stock: Number(f.get('stock')),
              availability:
                f.get('availability') === 'upcoming' ? 'upcoming' : 'available',
              image,
              description: String(f.get('description')),
              material: String(f.get('material')),
              dimensions: String(f.get('dimensions')),
              active: f.get('active') === 'on',
              featured: f.get('featured') === 'on',
            });
            await saved();
          } catch (e) {
            setError(message(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="form-grid">
          <label>
            Mahsulot nomi
            <Input
              name="name"
              required
              minLength={2}
              maxLength={160}
              defaultValue={product.name}
            />
          </label>
          <fieldset className="editor-choices">
            <legend>Kategoriya</legend>
            <div className="max-h-40 overflow-y-auto">
              {categories.map((c) => (
                <label key={c.id}>
                  <input
                    type="radio"
                    name="category"
                    required
                    value={c.name}
                    defaultChecked={product.category === c.name}
                  />
                  {c.name}
                </label>
              ))}
            </div>
            {!categories.length && (
              <small>Avval Kategoriyalar bo‘limida kategoriya yarating.</small>
            )}
          </fieldset>
          <label>
            Narx (so‘m)
            <Input
              name="price"
              type="number"
              required
              min="1"
              max="1000000000"
              step="1"
              defaultValue={product.price || ''}
            />
          </label>
          <label>
            Eski narx (ixtiyoriy)
            <Input
              name="old_price"
              type="number"
              min="1"
              max="1000000000"
              step="1"
              defaultValue={product.old_price || ''}
            />
          </label>
          <fieldset className="editor-choices">
            <legend>Sotuv holati</legend>
            <div>
              <label>
                <input
                  type="radio"
                  name="availability"
                  value="available"
                  defaultChecked={product.availability !== 'upcoming'}
                />{' '}
                Sotuvda mavjud
              </label>
              <label>
                <input
                  type="radio"
                  name="availability"
                  value="upcoming"
                  defaultChecked={product.availability === 'upcoming'}
                />{' '}
                Tez kunda
              </label>
            </div>
            <small>
              Tez kunda mahsulotini ko‘rish mumkin, lekin hozir buyurtma berilmaydi.
            </small>
          </fieldset>
          <label>
            Qoldiq (dona)
            <Input
              name="stock"
              type="number"
              required
              min="0"
              max="100000"
              step="1"
              defaultValue={product.stock}
            />
          </label>
          <label>
            O‘lcham
            <Input
              name="dimensions"
              required
              maxLength={160}
              defaultValue={product.dimensions}
            />
          </label>
        </div>
        <label>
          Material
          <Input
            name="material"
            required
            maxLength={200}
            defaultValue={product.material}
          />
        </label>
        <label>
          Rasm havolasi
          <Input
            name="image"
            placeholder="https://... yoki /images/sofa.jpg"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            disabled={uploading}
          />
        </label>
        <label>
          Rasm yuklash (JPG, PNG, WebP · 5 MB)
          <Input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy || uploading}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setUploading(true);
              setError('');
              try {
                setImageUrl(await api.uploadProductImage(file));
              } catch (e) {
                setError(message(e));
              } finally {
                setUploading(false);
              }
            }}
          />
        </label>
        {uploading && <p role="status">Rasm yuklanmoqda…</p>}
        {imageUrl && (
          <ProductImage
            product={{ image: imageUrl, name: product.name || 'Mahsulot rasmi' }}
            className="upload-preview"
          />
        )}
        <label>
          Tavsif
          <Textarea
            name="description"
            required
            maxLength={3000}
            defaultValue={product.description}
          />
        </label>
        <div className="form-grid">
          <label className="check">
            <input name="active" type="checkbox" defaultChecked={product.active} />
            Katalogda ko‘rsatish
          </label>
          <label className="check">
            <input name="featured" type="checkbox" defaultChecked={product.featured} />
            Tavsiya etilgan
          </label>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <Button
          variant="default"
          className="btn"
          disabled={busy || uploading || !categories.length}
        >
          {busy ? 'Saqlanmoqda…' : 'Mahsulotni saqlash'}
        </Button>
      </form>
    </Modal>
  );
}
