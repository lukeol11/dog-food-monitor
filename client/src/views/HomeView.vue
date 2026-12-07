<script setup lang="ts">
import PetList from '@/components/PetList.vue'
import { useAccountStore } from '@/stores/account'

const account = useAccountStore()
</script>

<template>
  <section>
    <h1>Hi {{ account.user?.name ?? account.user?.email }}</h1>
    <dl>
      <dt>Email</dt>
      <dd>{{ account.user?.email }}</dd>
      <dt>Time zone</dt>
      <dd>{{ account.user?.timezone }}</dd>
      <dt>Tractive account</dt>
      <dd>{{ account.tractive?.email }}</dd>
    </dl>
    <PetList />
  </section>
</template>
