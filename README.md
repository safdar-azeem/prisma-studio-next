# prisma-studio-next

A redesigned Prisma Studio database editor with automatic table grouping, seamless shard switching, and a cleaner, more polished interface.

![Prisma Studio Next](https://raw.githubusercontent.com/safdar-azeem/prisma-studio-next/main/prisma-studio-next-thumbnail.jpeg)

`prisma-studio-next` preserves the original Prisma Studio features, including schema exploration, record editing, filtering, sorting, pagination, table relations, and SQL queries.

## What It Adds

- Redesigned and improved Studio UI
- Better overall user experience
- Automatic grouping of related tables
- Easy switching between database shards
- Cleaner navigation for large schemas
- Improved table browsing and editing

## Prisma Sharding Integration

This package is used by [`prisma-sharding`](https://github.com/safdar-azeem/prisma-sharding) as its database editor.

When Studio is launched through `prisma-sharding`, all configured shards are available in one interface and can be switched without opening separate Studio instances.

## Notice

`prisma-studio-next` is an independently maintained fork of Prisma Studio. It is not the official `@prisma/studio-core` package.

## Licence

Licensed under Apache-2.0. See `NOTICE` for preserved Prisma attribution and brand terms.
