import { sqliteTable, text, integer, real, uniqueIndex } from 'drizzle-orm/sqlite-core';
export const rooms=sqliteTable('rooms',{
  id:text('id').primaryKey(),secret:text('secret').notNull(),title:text('title').notNull().default('Nuestra sala'),mediaKey:text('media_key'),fingerprint:text('fingerprint'),name:text('name'),size:integer('size').notNull().default(0),type:text('type'),
  position:real('position').notNull().default(0),playing:integer('playing').notNull().default(0),updated:integer('updated').notNull(),version:integer('version').notNull().default(0),
});
export const messages=sqliteTable('messages',{
  id:integer('id').primaryKey({autoIncrement:true}),room:text('room').notNull(),name:text('name').notNull(),body:text('body').notNull(),created:integer('created').notNull(),kind:text('kind').notNull().default('text'),
});
export const uploads=sqliteTable('uploads',{
  id:text('id').primaryKey(),room:text('room').notNull(),key:text('key').notNull(),uploadId:text('upload_id').notNull(),name:text('name').notNull(),size:integer('size').notNull(),type:text('type').notNull(),fingerprint:text('fingerprint').notNull().default(''),parts:text('parts').notNull().default('[]'),
},t=>[uniqueIndex('one_upload').on(t.room)]);
export const devices=sqliteTable('devices',{id:text('id').primaryKey(),room:text('room').notNull(),name:text('name').notNull(),saved:text('saved'),saving:text('saving'),seen:integer('seen').notNull()});
export const uploadParts=sqliteTable('upload_parts',{id:text('id').primaryKey(),upload:text('upload').notNull(),part:integer('part').notNull(),etag:text('etag').notNull(),digest:text('digest').notNull()});
export const controlSequences=sqliteTable('control_sequences',{id:text('id').primaryKey(),seq:integer('seq').notNull()});
export const storageOperations=sqliteTable('storage_operations',{
  period:text('period').primaryKey(),
  count:integer('count').notNull(),
});
