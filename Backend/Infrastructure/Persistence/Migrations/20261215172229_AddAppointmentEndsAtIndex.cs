using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Infrastructure.Persistence.Migrations;

/// <summary>
/// Index on appointments.ends_at for the agenda (task 1b-18b). The agenda filters with
/// "starts_at &lt; end AND start &lt; ends_at"; for today and later days only the recent and future appointments
/// pass the ends_at condition, so the index avoids reading the whole history. An index on starts_at does not help,
/// because almost every appointment starts before the requested day ends. Written in SQL because starts_at and
/// ends_at belong to the complex property Slot, like the EXCLUDE constraints of AddAppointmentOverlapConstraints.
/// </summary>
public partial class AddAppointmentEndsAtIndex : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("CREATE INDEX ix_appointments_ends_at ON appointments (ends_at);");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("DROP INDEX ix_appointments_ends_at;");
    }
}
