const SANITY_PROJECT_ID = 'kx2ns97o';
const SANITY_DATASET = 'production';
const SANITY_API_VERSION = '2024-01-01';

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.STRIPE_SECRET_KEY) {
    return Response.json({ error: 'Stripe key not configured' }, { status: 500 });
  }

  try {
    const { items } = await request.json();
    if (!Array.isArray(items) || items.length === 0) {
      return Response.json({ error: 'Cart is empty' }, { status: 400 });
    }

    // Fetch live prices and sold status directly from Sanity (uncached)
    const ids = items.map((i) => i.id);
    const sanityParams = new URLSearchParams({
      query: `*[_type == "purse" && _id in $ids]{ _id, title, price, listingType, sold, "image": images[0].asset->url }`,
      $ids: JSON.stringify(ids),
    });
    const sanityUrl = `https://${SANITY_PROJECT_ID}.api.sanity.io/v${SANITY_API_VERSION}/data/query/${SANITY_DATASET}?${sanityParams}`;

    const sanityRes = await fetch(sanityUrl);
    const sanityData = await sanityRes.json();
    const purses = sanityData.result || [];

    const origin = new URL(request.url).origin;
    const params = new URLSearchParams();
    params.append('mode', 'payment');
    params.append('success_url', `${origin}/?checkout=success`);
    params.append('cancel_url', `${origin}/?checkout=cancelled`);
    params.append('shipping_address_collection[allowed_countries][0]', 'US');
    params.append('shipping_address_collection[allowed_countries][1]', 'PR');

    let index = 0;
    for (const cartItem of items) {
      const purse = purses.find((p) => p._id === cartItem.id);
      if (!purse || purse.sold) {
        return Response.json(
          { error: `"${purse?.title || 'An item'}" is no longer available.` },
          { status: 400 }
        );
      }

      const qty = purse.listingType === 'one-of-a-kind'
        ? 1
        : Math.max(1, Number(cartItem.qty) || 1);

      params.append(`line_items[${index}][price_data][currency]`, 'usd');
      params.append(`line_items[${index}][price_data][product_data][name]`, purse.title);
      if (purse.image) {
        params.append(
          `line_items[${index}][price_data][product_data][images][0]`,
          `${purse.image}?w=600&auto=format`
        );
      }
      params.append(`line_items[${index}][price_data][unit_amount]`, String(Math.round(purse.price * 100)));
      params.append(`line_items[${index}][quantity]`, String(qty));
      index++;
    }

    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    const session = await stripeRes.json();
    if (!stripeRes.ok) {
      return Response.json({ error: session.error?.message || 'Stripe error' }, { status: 400 });
    }

    return Response.json({ url: session.url });
  } catch (err) {
    return Response.json({ error: 'Checkout failed' }, { status: 500 });
  }
}