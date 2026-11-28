import { column, Schema, Table } from '@powersync/common';

const spike = new Table({ note: column.text });

export const spikeSchema = new Schema({ spike });
