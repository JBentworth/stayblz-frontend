export default function SchemaNotice({ message }: { message?: string }) {
  return (
    <section className="rp-alert is-warn" role="alert">
      <h2>Reproduction records are not ready yet</h2>
      <p>
        {message ||
          "This barn's database still needs the reproduction tables. Barn staff should run the Apply reproduction migration workflow in stayblz-backend, then reload this page."}
      </p>
    </section>
  );
}
