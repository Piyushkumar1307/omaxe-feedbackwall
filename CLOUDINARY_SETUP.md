# Cloudinary storage

Enter these values in the `.env` file beside `server.py`, then restart the server. The server loads this file automatically; existing shell environment variables take precedence. Do not put credentials in files served from `dist` or commit them to Git. Alternatively, set the variables in your shell:

```sh
export CLOUDINARY_CLOUD_NAME='primary-cloud-name'
export CLOUDINARY_API_KEY='primary-api-key'
export CLOUDINARY_API_SECRET='primary-api-secret'

export CLOUDINARY_CLOUD_NAME_FALLBACK_1='fallback-1-cloud-name'
export CLOUDINARY_API_KEY_FALLBACK_1='fallback-1-api-key'
export CLOUDINARY_API_SECRET_FALLBACK_1='fallback-1-api-secret'

export CLOUDINARY_CLOUD_NAME_FALLBACK_2='fallback-2-cloud-name'
export CLOUDINARY_API_KEY_FALLBACK_2='fallback-2-api-key'
export CLOUDINARY_API_SECRET_FALLBACK_2='fallback-2-api-secret'

export CLOUDINARY_CLOUD_NAME_FALLBACK_3='fallback-3-cloud-name'
export CLOUDINARY_API_KEY_FALLBACK_3='fallback-3-api-key'
export CLOUDINARY_API_SECRET_FALLBACK_3='fallback-3-api-secret'

python3 server.py
```

Uploads try the primary account, then each configured fallback in order. A compressed copy is saved in Neon first and is used if no cloud upload succeeds or a cloud image cannot be displayed. Photos without a Cloudinary copy are retried while the server is running. The fallback accounts do not replicate existing cloud files.
