import { defineField, defineType } from 'sanity'

export const purse = defineType({
  name: 'purse',
  title: 'Purse',
  type: 'document',
  fields: [
    defineField({
      name: 'title',
      title: 'Purse Name',
      type: 'string',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'slug',
      title: 'URL Slug',
      type: 'slug',
      options: { source: 'title', maxLength: 96 },
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'price',
      title: 'Price (USD)',
      type: 'number',
      validation: (Rule) => Rule.required().positive(),
    }),
    defineField({
      name: 'listingType',
      title: 'Listing Type',
      type: 'string',
      options: {
        list: [
          { title: 'One-of-a-kind (1 in stock)', value: 'one-of-a-kind' },
          { title: 'Made to order', value: 'made-to-order' },
        ],
        layout: 'radio',
      },
      initialValue: 'one-of-a-kind',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'sold',
      title: 'Mark as Sold',
      type: 'boolean',
      initialValue: false,
      description: 'Turn on to hide the Add to Cart button and show a Sold badge.',
    }),
    defineField({
      name: 'images',
      title: 'Photos',
      type: 'array',
      of: [{ type: 'image', options: { hotspot: true } }],
      validation: (Rule) => Rule.required().min(1),
    }),
    defineField({
      name: 'description',
      title: 'Description',
      type: 'text',
      rows: 4,
    }),
    defineField({
      name: 'dimensions',
      title: 'Dimensions (optional)',
      type: 'string',
      description: 'Example: 10" W x 8" H x 3" D',
    }),
  ],
})