import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { openDatabase } from '@/data/powersync/open-database';
import { spikeSchema } from '@/data/powersync/spike-schema';
import { colors } from '@/ui/theme';

export default function SpikeScreen() {
  const [message, setMessage] = useState('abrindo…');

  useEffect(() => {
    (async () => {
      try {
        const db = openDatabase(spikeSchema, 'spike.db');
        await db.init();
        await db.execute('INSERT INTO spike (id, note) VALUES (uuid(), ?)', ['ok']);
        const rows = await db.getAll<{ note: string }>('SELECT note FROM spike');
        setMessage(`spike ok: ${rows.length} linha(s)`);
      } catch (error) {
        setMessage(`erro: ${String(error)}`);
      }
    })();
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: colors.text, fontSize: 18 }}>{message}</Text>
    </View>
  );
}
