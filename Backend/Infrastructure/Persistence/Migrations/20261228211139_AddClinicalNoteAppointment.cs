using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddClinicalNoteAppointment : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "appointment_id",
                table: "clinical_notes",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "ix_clinical_notes_appointment_id",
                table: "clinical_notes",
                column: "appointment_id");

            migrationBuilder.AddForeignKey(
                name: "fk_clinical_notes_appointments_appointment_id",
                table: "clinical_notes",
                column: "appointment_id",
                principalTable: "appointments",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "fk_clinical_notes_appointments_appointment_id",
                table: "clinical_notes");

            migrationBuilder.DropIndex(
                name: "ix_clinical_notes_appointment_id",
                table: "clinical_notes");

            migrationBuilder.DropColumn(
                name: "appointment_id",
                table: "clinical_notes");
        }
    }
}
