export function getNoStoreState(hasVisionForm: boolean) {
  return hasVisionForm
    ? {
        title: "Create your store",
        body: "We've got your Vision Form. Next, create your store.",
        primaryLabel: "Create a store",
        primaryHref: "https://www.pixeocommerce.com/dashboard",
      }
    : {
        title: "Complete your Vision Form",
        body: "Tell us about your brand so we can build your store.",
        primaryLabel: "Complete your Vision Form",
        primaryHref: "https://www.pixeocommerce.com/vision-form",
      };
}
